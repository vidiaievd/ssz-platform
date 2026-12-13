import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import { toNarrationScript } from '@ssz/shared-kernel/narration';

import type { AppConfig } from '../../config/configuration.js';
import { peaksOf, pcmSamples } from '../../infrastructure/audio/audio-measure.js';
import { buildWav, parseWav, pcmDurationMs, trimSilenceAt } from '../../infrastructure/audio/wav.js';
import { RequestUploadCommand } from '../assets/application/commands/request-upload/request-upload.command.js';
import type { RequestUploadResult } from '../assets/application/commands/request-upload/request-upload.command.js';
import { StoreSynthesizedAudioCommand } from '../assets/application/commands/store-synthesized-audio/store-synthesized-audio.command.js';
import type { StoreSynthesizedAudioResult } from '../assets/application/commands/store-synthesized-audio/store-synthesized-audio.command.js';
import { AssetPurger } from '../assets/application/services/asset-purger.js';
import type { MediaAssetDomainError } from '../assets/domain/exceptions/media-asset.exceptions.js';
import {
  PLATFORM_OWNER_ID,
  WORD_REFERENCE_CLIP,
  normalizeReferenceWord,
  wordReferenceKey,
} from '../assets/domain/policies/reference-clip-policy.js';
import { MEDIA_ASSET_REPOSITORY } from '../assets/domain/repositories/media-asset.repository.interface.js';
import type { IMediaAssetRepository } from '../assets/domain/repositories/media-asset.repository.interface.js';
import { REFERENCE_SYNTHESIZER } from '../../shared/application/ports/reference-synthesizer.port.js';
import type {
  IReferenceSynthesizer,
  WordAloneAudio,
  WordAloneSound,
} from '../../shared/application/ports/reference-synthesizer.port.js';
import { Result } from '../../shared/kernel/result.js';
import { WordReferenceStore, type WordReferenceRow } from './word-reference.store.js';

/** As many points as the processing worker draws a recording with (`WAVEFORM_BINS`). */
const WAVEFORM_BINS = 100;
/** A word is short; a longer "word" is a misuse of the route (ai-service takes 64 too). */
const MAX_WORD_LENGTH = 64;

/**
 * What the trainer gets for a word (plan 95, step 2):
 * - `ok` — the clip (WAV, silence trimmed) with its length, waveform and sounds, all on the
 *   stored clip's time axis;
 * - `rejected` — synthesized, and not kept: heard as another word or saying the other toneme
 *   (`reason` is ai-service's: `not_heard`, `not_aligned`, `not_measured`, `tone_unsure`,
 *   `tone_mismatch`);
 * - `refused` — nothing to synthesize: `not_a_word`, `language_not_supported` (no voice or no
 *   lexicon for it), `not_in_lexicon`, `tone_ambiguous`.
 * `cached` is false when this ask is what made (or re-asked) the word.
 */
export type WordReference =
  | {
      status: 'ok';
      language: string;
      word: string;
      voice: string;
      assetId: string;
      durationMs: number;
      peaks: number[];
      sounds: WordAloneSound[] | null;
      tone: 1 | 2 | null;
      accuracy: number;
      cached: boolean;
    }
  | {
      status: 'rejected' | 'refused';
      language: string;
      word: string;
      voice: string | null;
      reason: string;
      tone: 1 | 2 | null;
      cached: boolean;
    };

/**
 * Not an answer about the word, so never kept: `NOT_AVAILABLE` (synthesis switched off — on again
 * later), `SYNTHESIS_FAILED` (ai-service, a model or the pitch tracker did not answer),
 * `ASSET_REJECTED` (the clip could not be stored).
 */
export type WordReferenceError = 'NOT_AVAILABLE' | 'SYNTHESIS_FAILED' | 'ASSET_REJECTED';

/**
 * The reference of a word said alone, for the whole platform (plan 95, step 2, Q6 = B, Q7 = A): the
 * pronunciation trainer's, and since plan 91 (phase 5, F1) the pronunciation session's sounds — the
 * word said by a cloud voice and toneme-checked by ai-service (Q4 = A — a trainer must not teach the
 * wrong toneme). Synthesized once per (language, word, voice); the next learner gets it from
 * `word_reference_clips`. A word that cannot get one is kept as such too and asked anew only with
 * `retry`. The asset is the platform's WAV, not mp3: an encoder's delay would shift the sounds
 * against the waveform the trainer draws them on.
 *
 * The language's voices are tried in order (plan 91, 1.8-145): a voice whose clip the check rejects
 * (another toneme, not heard) hands the word to the next one, and a stored clip of any of them is
 * the answer — the earliest voice's when several are kept. A refusal is about the word, not the
 * voice (`not_in_lexicon`, `tone_ambiguous`), so it ends the walk; every voice rejected → the first
 * voice's rejection.
 */
@Injectable()
export class WordReferenceService {
  private readonly logger = new Logger(WordReferenceService.name);
  private readonly inFlight = new Map<string, Promise<Result<WordReference, WordReferenceError>>>();
  private readonly voices: Record<string, string[]>;

  constructor(
    @Inject(REFERENCE_SYNTHESIZER) private readonly synthesizer: IReferenceSynthesizer,
    @Inject(MEDIA_ASSET_REPOSITORY) private readonly assets: IMediaAssetRepository,
    private readonly store: WordReferenceStore,
    private readonly purger: AssetPurger,
    private readonly commandBus: CommandBus,
    config: ConfigService<AppConfig>,
  ) {
    this.voices = config.get<AppConfig['wordReferenceVoices']>('wordReferenceVoices') ?? {};
  }

  async getOrCreate(
    rawWord: string,
    rawLanguage: string,
    options: { retry?: boolean } = {},
  ): Promise<Result<WordReference, WordReferenceError>> {
    const language = rawLanguage.trim().toLowerCase();
    const word = normalizeReferenceWord(rawWord);
    const voices = this.voices[language] ?? [];
    // Decided here, never kept: the text and the configuration answer them, not a paid call.
    if (word.length === 0 || word.length > MAX_WORD_LENGTH || /\s/u.test(word)) {
      return Result.ok({
        status: 'refused',
        language,
        word,
        voice: voices[0] ?? null,
        reason: 'not_a_word',
        tone: null,
        cached: false,
      });
    }
    if (voices.length === 0) {
      return Result.ok({
        status: 'refused',
        language,
        word,
        voice: null,
        reason: 'language_not_supported',
        tone: null,
        cached: false,
      });
    }

    const stored = await Promise.all(voices.map((voice) => this.store.find({ language, word, voice })));
    const kept = stored.find((row) => row?.status === 'ok');
    if (kept) return Result.ok(answerOf(kept, true));
    const refusal = stored.find((row) => row?.status === 'refused');
    if (refusal && !options.retry) return Result.ok(answerOf(refusal, true));
    if (!options.retry && stored.every((row) => row !== null)) return Result.ok(answerOf(stored[0]!, true));

    const key = `${language}:${word}`;
    const pending = this.inFlight.get(key);
    if (pending) return pending;
    const work = this.walk(language, word, voices, stored, options.retry === true).finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, work);
    return work;
  }

  /**
   * The voices in order, synthesizing those without a row (or, on `retry`, without a clip), until one
   * keeps a clip or the word is refused. Every voice rejected → the first voice's rejection.
   */
  private async walk(
    language: string,
    word: string,
    voices: readonly string[],
    stored: ReadonlyArray<WordReferenceRow | null>,
    retry: boolean,
  ): Promise<Result<WordReference, WordReferenceError>> {
    let first: WordReference | null = null;
    for (const [i, voice] of voices.entries()) {
      const row = stored[i] ?? null;
      let answer: WordReference;
      if (row && !retry) {
        answer = answerOf(row, true);
      } else {
        const made = await this.make(language, word, voice, wordReferenceKey(language, word, voice));
        if (made.isFail) return made;
        answer = made.value;
      }
      if (answer.status !== 'rejected') return Result.ok(answer);
      first ??= answer;
    }
    return Result.ok({ ...first!, cached: false });
  }

  private async make(
    language: string,
    word: string,
    voice: string,
    key: string,
  ): Promise<Result<WordReference, WordReferenceError>> {
    let made;
    try {
      made = await this.synthesizer.wordAlone(word, language, voice, { checkTone: true });
    } catch (err) {
      this.logger.warn(`Word reference «${word}» (${language}) not made: ${err instanceof Error ? err.message : String(err)}`);
      return Result.fail('SYNTHESIS_FAILED');
    }

    if (made.status === 'refused') {
      if (made.reason === 'not_available') return Result.fail('NOT_AVAILABLE');
      return Result.ok(answerOf(await this.keep({ status: 'refused', language, word, voice, reason: made.reason, accuracy: null, tone: null, measure: null }), false));
    }
    if (made.status === 'rejected') {
      this.logger.log(`Word reference «${word}» (${language}, ${voice}) rejected: ${made.reason}, toneme ${made.tone ?? '–'}`);
      const row: WordReferenceRow = {
        status: 'rejected',
        language,
        word,
        voice,
        reason: made.reason,
        accuracy: made.accuracy,
        tone: made.tone,
        measure: made.measure,
      };
      return Result.ok(answerOf(await this.keep(row), false));
    }

    let clip: TrimmedClip;
    try {
      clip = trimmed(made.clip);
    } catch (err) {
      this.logger.warn(`Word reference «${word}» (${language}) not read: ${err instanceof Error ? err.message : String(err)}`);
      return Result.fail('SYNTHESIS_FAILED');
    }
    const assetId = await this.storeAsset(clip.wav, made.clip.voice, language, word, key);
    if (!assetId) return Result.fail('ASSET_REJECTED');

    const saved = await this.store.save({
      status: 'ok',
      language,
      word,
      voice,
      assetId,
      accuracy: made.clip.accuracy,
      tone: made.clip.tone,
      measure: made.clip.measure,
      sounds: clip.sounds,
      durationMs: clip.durationMs,
      peaks: clip.peaks,
    });
    if (!saved.written) await this.drop(assetId, word);
    else this.logger.log(`Word reference «${word}» (${language}) kept: ${made.clip.voice}, toneme ${made.clip.tone ?? '–'}`);
    return Result.ok(answerOf(saved.row, !saved.written));
  }

  /** A refusal or rejection, kept; a clip another node kept meanwhile wins over it. */
  private async keep(row: WordReferenceRow): Promise<WordReferenceRow> {
    return (await this.store.save(row)).row;
  }

  /** The clip as a SYNTHESIZED WAV asset of the platform, finalized like an upload; null when refused. */
  private async storeAsset(wav: Buffer, voice: string, language: string, word: string, key: string): Promise<string | null> {
    const requested: Result<RequestUploadResult, MediaAssetDomainError> = await this.commandBus.execute(
      new RequestUploadCommand(
        PLATFORM_OWNER_ID,
        'audio/wav',
        BigInt(wav.length),
        'word-reference.wav',
        WORD_REFERENCE_CLIP,
        key,
        'SYNTHESIZED',
      ),
    );
    if (requested.isFail) return null;
    const stored: StoreSynthesizedAudioResult = await this.commandBus.execute(
      new StoreSynthesizedAudioCommand(requested.value.assetId, PLATFORM_OWNER_ID, wav, 'audio/wav', {
        provider: this.synthesizer.provider,
        voice,
        lang: language,
        textHash: toNarrationScript(word, language).textHash,
        segments: 1,
      }),
    );
    return stored.isFail ? null : requested.value.assetId;
  }

  /** Another node kept the word first: this clip names nothing, so it goes. */
  private async drop(assetId: string, word: string): Promise<void> {
    try {
      const asset = await this.assets.findById(assetId);
      if (asset) await this.purger.purge(asset);
    } catch (err) {
      this.logger.warn(`Spare word reference ${assetId} («${word}») not purged: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

interface TrimmedClip {
  wav: Buffer;
  durationMs: number;
  peaks: number[];
  sounds: WordAloneSound[] | null;
}

/**
 * The clip without the silence Azure pads a word with, and everything measured on it moved onto
 * the trimmed clip's time axis: the sounds by what was cut from the front, the waveform and length
 * of what is stored. Exported for tests.
 */
export function trimmed(clip: Pick<WordAloneAudio, 'wav' | 'sounds'>): TrimmedClip {
  const { pcm, cutMs } = trimSilenceAt(parseWav(clip.wav));
  const durationMs = pcmDurationMs(pcm);
  const sounds =
    clip.sounds?.map((s) => {
      const startMs = Math.min(durationMs, Math.max(0, Math.round(s.startMs - cutMs)));
      const endMs = Math.min(durationMs, Math.max(startMs, Math.round(s.startMs + s.durationMs - cutMs)));
      return { ...s, startMs, durationMs: endMs - startMs };
    }) ?? null;
  // The voices answer 16-bit mono; the waveform is of the first channel otherwise.
  const samples = pcmSamples(pcm.data).filter((_, i) => i % pcm.channels === 0);
  return { wav: buildWav(pcm), durationMs, peaks: peaksOf(samples, WAVEFORM_BINS), sounds };
}

function answerOf(row: WordReferenceRow, cached: boolean): WordReference {
  if (row.status === 'ok') {
    return {
      status: 'ok',
      language: row.language,
      word: row.word,
      voice: row.voice,
      assetId: row.assetId,
      durationMs: row.durationMs,
      peaks: row.peaks,
      sounds: row.sounds,
      tone: row.tone,
      accuracy: row.accuracy,
      cached,
    };
  }
  return {
    status: row.status,
    language: row.language,
    word: row.word,
    voice: row.voice,
    reason: row.reason,
    tone: row.tone,
    cached,
  };
}
