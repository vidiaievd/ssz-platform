import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { LlmError } from '../../domain/llm-error.js';
import type { SpeechModelRef } from '../../domain/model-features.js';
import type { SpeechAssessor } from '../../domain/speech-assessor.port.js';
import type { SpeechRequest } from '../../domain/speech-request.js';
import type { SpeechResult } from '../../domain/speech-result.js';
import { wavDurationMs } from '../../domain/wav.js';
import { readCredential } from '../credentials.js';
import { AzureContinuousRecognizer } from './azure-continuous.recognizer.js';
import { fromFetchFailure, fromStatus } from './azure-errors.js';
import { hearingOf, mergeSegments, NOTHING_HEARD, type AzureRecognition } from './azure-result.js';

/** Course language → Azure locale. Azure has no Nynorsk recognizer. */
const AZURE_LOCALE: Record<string, string> = { nb: 'nb-NO', en: 'en-US' };

/** Azure's REST endpoint for short audio takes at most 30 s with pronunciation assessment. */
export const AZURE_REST_MAX_AUDIO_SECONDS = 30;

/**
 * Azure AI Speech with Pronunciation Assessment (plan 82, step 9) — the REST endpoint for short
 * audio: `POST {baseUrl}/speech/recognition/conversation/cognitiveservices/v1`, the WAV as the
 * body, the key in `Ocp-Apim-Subscription-Key`, the assessment asked for in a base64
 * `Pronunciation-Assessment` header. `baseUrl` is the resource's speech endpoint
 * (`https://<region>.stt.speech.microsoft.com`).
 *
 * Unlike a plain recognizer, pronunciation assessment is meant to be given the passage: it
 * aligns what it heard with it (miscue on), so a skipped word comes back as an omission and an
 * extra one as an insertion. The words heard are the aligned words minus omissions; their
 * scores are feedback only (§2.3) — the engine rules from the words.
 *
 * Without `pronunciation` the passage is not sent and the call is plain recognition, so the
 * recognizer is not primed (see `SpeechRequest.referenceText`).
 *
 * The REST endpoint takes 30 s at most; a longer recording (up to the model's `maxAudioSeconds`)
 * goes through the Speech SDK's continuous recognition instead (step 9b,
 * `AzureContinuousRecognizer`), whose phrases are put together by `mergeSegments`.
 */
@Injectable()
export class AzureSpeechAssessor implements SpeechAssessor {
  readonly kind = 'azure_speech' as const;

  constructor(private readonly continuous: AzureContinuousRecognizer) {}

  async assess(request: SpeechRequest, model: SpeechModelRef): Promise<SpeechResult> {
    const key = readCredential(model.provider);
    if (!key) throw new LlmError('auth', `Provider "${model.provider.code}" is not configured: no credentialRef`);
    const baseUrl = model.provider.baseUrl;
    if (!baseUrl) {
      throw new LlmError('auth', `Provider "${model.provider.code}" is not configured: baseUrl is not set`);
    }
    const durationMs = wavDurationMs(request.audio.data);
    if (durationMs === null) throw new LlmError('invalid_request', 'Azure Speech: audio is not a WAV recording');
    if (durationMs > model.features.maxAudioSeconds * 1000) {
      throw new LlmError('invalid_request', `Azure Speech: audio is longer than ${model.features.maxAudioSeconds} s`);
    }
    const locale = AZURE_LOCALE[request.language];
    if (!locale || !model.features.languages.includes(request.language)) {
      throw new LlmError('invalid_request', `Azure Speech: language "${request.language}" is not supported`);
    }
    const assess = request.pronunciation && model.features.pronunciation;
    const passage = assess ? request.referenceText : null;
    if (assess && passage === null) {
      throw new LlmError('invalid_request', 'Azure Speech: pronunciation is assessed against a reference text only');
    }
    if (durationMs > AZURE_REST_MAX_AUDIO_SECONDS * 1000) {
      return this.assessLong(request, { baseUrl, key, locale, passage, durationMs });
    }

    const url = new URL(
      'speech/recognition/conversation/cognitiveservices/v1',
      baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`,
    );
    url.searchParams.set('language', locale);
    url.searchParams.set('format', 'detailed');
    url.searchParams.set('wordLevelTimestamps', 'true');
    const requestId = randomUUID();
    const headers: Record<string, string> = {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
      Accept: 'application/json',
      'X-ClientRequestId': requestId,
    };
    if (passage !== null) headers['Pronunciation-Assessment'] = assessmentHeader(passage);

    const started = Date.now();
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers,
        // Recordings are read into plain ArrayBuffers, never shared memory.
        body: request.audio.data as Uint8Array<ArrayBuffer>,
        signal: AbortSignal.timeout(request.timeoutMs),
      });
    } catch (err) {
      throw fromFetchFailure(err);
    }
    if (!response.ok) throw await fromStatus(response);

    let body: AzureRecognition;
    try {
      body = (await response.json()) as AzureRecognition;
    } catch (err) {
      throw fromFetchFailure(err);
    }

    const providerRequestId = response.headers.get('x-requestid') ?? response.headers.get('apim-request-id') ?? requestId;
    const common = { audioMs: durationMs, providerRequestId, latencyMs: Date.now() - started };

    if (NOTHING_HEARD.has(body?.RecognitionStatus)) {
      return { transcript: '', words: [], pronunciation: null, ...common };
    }
    const best = body?.RecognitionStatus === 'Success' ? body.NBest?.[0] : undefined;
    if (!best) throw new LlmError('unknown', `Azure Speech: recognition status "${body?.RecognitionStatus}"`);
    return { ...hearingOf(best, assess), ...common };
  }

  /** Over 30 s: continuous recognition through the Speech SDK, phrase by phrase. */
  private async assessLong(
    request: SpeechRequest,
    call: { baseUrl: string; key: string; locale: string; passage: string | null; durationMs: number },
  ): Promise<SpeechResult> {
    const started = Date.now();
    const { segments, sessionId } = await this.continuous.recognize({
      baseUrl: call.baseUrl,
      key: call.key,
      locale: call.locale,
      wav: request.audio.data,
      referenceText: call.passage,
      timeoutMs: request.timeoutMs,
    });
    return {
      ...mergeSegments(segments, call.passage),
      audioMs: call.durationMs,
      providerRequestId: sessionId,
      latencyMs: Date.now() - started,
    };
  }
}

/**
 * What the assessment is asked for: 0–100 scores per word and per sound (plan 88, step 4 — the
 * sounds are named by the pronunciation lexicon), against the passage, with miscue.
 */
function assessmentHeader(referenceText: string): string {
  const params = {
    ReferenceText: referenceText,
    GradingSystem: 'HundredMark',
    Granularity: 'Phoneme',
    Dimension: 'Comprehensive',
    EnableMiscue: true,
  };
  return Buffer.from(JSON.stringify(params), 'utf8').toString('base64');
}
