import { randomUUID } from 'node:crypto';
import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { AiFeedback } from '@ssz/contracts';
import type { Payer } from '../../../../access/domain/payer.js';
import { periodEndOf } from '../../../../access/domain/refusal.js';
import { AiGateway, type GatewayCallOf, type GatewayFailureOf } from '../../../../gateway/application/ai-gateway.js';
import type { CallContext } from '../../../../ledger/domain/ai-call.js';
import { PassageSounds, type WordSounds } from '../../../../pronunciation/application/passage-sounds.js';
import { hasSoundInventory } from '../../../../pronunciation/domain/sound-inventory.js';
import { weakSounds } from '../../../../pronunciation/domain/weak-sounds.js';
import { lexicalWord } from '../../../../providers/domain/lexical.js';
import { audible, recordingLevel } from '../../../../providers/domain/recording-level.js';
import { takeEnvelope, type TakeEnvelope } from '../../../../providers/domain/take-envelope.js';
import { MIN_SPEECH_MS, shiftSpeechResult, trimTake } from '../../../../providers/domain/take-trim.js';
import type { SpeechResult } from '../../../../providers/domain/speech-result.js';
import { RECORDING_AUDIO_SOURCE, type IRecordingAudioSource } from '../../../voice-review/application/ports/recording-audio.source.js';
import { ExplanationLanguage } from '../../../application/explanation-language.js';
import {
  judgeSoundTarget,
  soundTargetOf,
  type SoundTarget,
  type SoundTargetRefusal,
  type TargetVerdict,
} from '../../domain/sound-target.js';
import { soundFindings, toVoiceFeedback, withSoundExplanations, type PassageHearing } from '../../domain/voice-feedback.js';
import type { SoundToExplain } from '../../../pronunciation-explain/domain/sound-explanations.js';
import { PRACTICE_VOICE } from '../../practice.capability.js';
import { SoundExplainer } from '../../../pronunciation-explain/application/sound-explainer.js';
import { PRONUNCIATION_EXPLAIN } from '../../../pronunciation-explain/pronunciation-explain.capability.js';
import { SENTENCE_CHECK_LIMITER, type ISentenceCheckLimiter } from '../ports/sentence-check.limiter.js';
import { EXPLAINED_MEMORY, type IExplainedMemory } from '../ports/explained-memory.js';
import { SOUND_SESSION_LIMITER, type ISoundSessionLimiter } from '../../../sound-session/application/ports/sound-session.limiter.js';
import { SOUND_SESSION_SURFACE } from '../../../sound-session/domain/sound-session.js';
import { WORD_CHECK_SURFACE } from '../../domain/word-check.js';
import { LearnerMonth } from '../learner-month.js';
import { SentenceCheckCommand, type SentenceCheckRequest } from './sentence-check.command.js';

/** Where a sentence try is paid from: the pronunciation drill, not the rehearsal (plan 86, step 6g). */
export const SENTENCE_CHECK_SURFACE = 'pronunciation_drill';

/**
 * Why no try was made, on purpose: `language_not_supported` (no sound inventory), `attempt_limit`
 * (the learner's tries of this sentence today are spent), `session_limit` (a session's takes are
 * spent, step 14.1), `learner_limit` (a word's take: the learner's month at the school is spent,
 * plan 106), `pool_empty`, `not_available`, `no_speech` (plan 95, step 13a: under
 * `MIN_SPEECH_MS` of voice in the take once its silence is cut — Azure is not asked); with a
 * target (step 13.3) `target_not_scored` (not a sound atom of the language, or its family is not
 * scored in that context — the toneme is `toneme-checks`') and `target_not_in_sentence`.
 * A failure's `errorCode` is the provider's, `gate_unavailable` / `unavailable`, or
 * `recording_missing` / `recording_not_ready` / `recording_unreadable` / `recording_inaudible`.
 */
export type SentenceCheckRefusal =
  | 'language_not_supported'
  | 'attempt_limit'
  | 'session_limit'
  | 'learner_limit'
  | 'pool_empty'
  | 'not_available'
  | 'no_speech'
  | SoundTargetRefusal;

/** The verdict on the target sound, and whether this take's feedback carries the model's explanation of its miss. */
export type SentenceCheckTargetOutcome = TargetVerdict & { explained: boolean };

export type SentenceCheckOutcome =
  /**
   * `target` only when one was asked for. `envelope` — the take's loudness in 20 ms frames on the
   * axis of the whole recording (the one of `feedback`'s times), for the client to draw the word
   * finer than media's peaks (plan 91, 1.8-107); null when the take could not be read as PCM.
   */
  | {
      status: 'ok';
      feedback: AiFeedback;
      target?: SentenceCheckTargetOutcome;
      envelope: TakeEnvelope | null;
      aiCallIds: string[];
    }
  /** `periodEnd` on `pool_empty`, when the gate knew it, and on `learner_limit`: when the allowance renews, ISO (plan 96, step 5). */
  | { status: 'refused'; reason: SentenceCheckRefusal; retryAfterMs: number | null; periodEnd?: string }
  | { status: 'failed'; errorCode: string; aiCallIds: string[] };

/**
 * One sentence of a reading heard on its own (plan 86, step 6g): the same path as a rehearsed
 * passage — Azure → `PassageSounds` (fluent) → `pronunciation_explain` for the weak sounds — for a
 * single take, in the `AiFeedback` shape (passage 0 is the sentence). Sold under `ai.practice`,
 * the school paying or the learner on their own plan, surface `pronunciation_drill`.
 *
 * Outside the school's per-exercise limit and monthly learner credits (a drill would burn them in
 * a minute); its own limit is tries per sentence per UTC day. The gate's pool still holds the
 * spend. Nothing is written but the ledger: no attempt, no verdict, no atom.
 *
 * A session's take (step 13.3) names a target sound: the verdict is ours, by the native
 * thresholds of the context, on the target words only (`judgeSoundTarget`). The model explains
 * every weak sound as before, except a miss of the target already explained on this element
 * (§5.5a: the same explanation twice is noise). The verdict is returned, not recorded — the
 * session rates the card. A session's take (`sessionId`, step 14.1) is paid from
 * `pronunciation_session` and counted against the session's takes, not the sentence's tries: a
 * word in its frame is said again on purpose. `explain: false` (a session's diagnostic, step 14.2)
 * measures and remarks without the model.
 *
 * A dictionary word's take (`wordCheck`, plan 106) is heard the same way from its own surface,
 * `word_check`, and is the one that counts against the learner's monthly credits at the school:
 * cards come by the hundred, and a drill's daily tries per sentence do not bound them.
 */
@CommandHandler(SentenceCheckCommand)
export class SentenceCheckHandler implements ICommandHandler<SentenceCheckCommand, SentenceCheckOutcome> {
  private readonly logger = new Logger(SentenceCheckHandler.name);

  constructor(
    private readonly gateway: AiGateway,
    @Inject(RECORDING_AUDIO_SOURCE) private readonly recordings: IRecordingAudioSource,
    @Inject(SENTENCE_CHECK_LIMITER) private readonly limiter: ISentenceCheckLimiter,
    @Inject(SOUND_SESSION_LIMITER) private readonly sessions: ISoundSessionLimiter,
    private readonly passageSounds: PassageSounds,
    private readonly languages: ExplanationLanguage,
    private readonly explainer: SoundExplainer,
    @Inject(EXPLAINED_MEMORY) private readonly memory: IExplainedMemory,
    private readonly month: LearnerMonth,
  ) {}

  async execute({ request }: SentenceCheckCommand): Promise<SentenceCheckOutcome> {
    if (!hasSoundInventory(request.language)) return { status: 'refused', reason: 'language_not_supported', retryAfterMs: null };
    const target = request.target ? soundTargetOf(request.language, request.sentence, request.target) : null;
    if (typeof target === 'string') return { status: 'refused', reason: target, retryAfterMs: null };

    if (request.wordCheck) {
      const spent = await this.month.spent(payerOf(request), request.userId, request.wordCheck.perLearnerMonthlyCredits);
      if (spent) return { status: 'refused', reason: 'learner_limit', retryAfterMs: null, periodEnd: spent.periodEnd };
    }
    if (request.sessionId !== null) {
      if (!(await this.sessions.take(request.sessionId))) return { status: 'refused', reason: 'session_limit', retryAfterMs: null };
    } else {
      const turn = await this.limiter.take(request.userId, request.sentence);
      if (!turn.allowed) return { status: 'refused', reason: 'attempt_limit', retryAfterMs: turn.retryAfterMs };
    }

    const take = await this.take(request.recordingAssetId);
    if ('errorCode' in take) return { status: 'failed', errorCode: take.errorCode, aiCallIds: [] };
    if (take.speechMs !== null && take.speechMs < MIN_SPEECH_MS) return { status: 'refused', reason: 'no_speech', retryAfterMs: null };

    const context: CallContext = {
      payer: payerOf(request),
      actor: { userId: request.userId, role: 'student' },
      surface: surfaceOf(request),
      subject: request.exerciseId ? { exerciseId: request.exerciseId, checkId: randomUUID() } : null,
    };
    const call = await this.gateway.callSpeech(PRACTICE_VOICE.code, context, {
      audio: { format: 'wav', data: take.wav },
      referenceText: request.sentence,
      language: request.language,
      pronunciation: true,
    });
    const calls: GatewayCallOf<unknown>[] = [call];
    if (call.routed.isFail) return notAnswered(call.routed.error, [call.recorded.callId]);

    // Azure heard the trimmed take; the client draws the whole one (step 13a).
    const heard = shiftSpeechResult(call.routed.value.result, take.leadMs);
    const scored = heard.pronunciation?.words ?? [];
    const sounds = target ? inContext(target, scored, await this.soundsOf(request, heard)) : await this.soundsOf(request, heard);
    const verdict = target ? judgeSoundTarget(request.language, target, scored, sounds) : null;
    const hearings: PassageHearing[] = [{ passageIndex: 0, heard, sounds }];
    let feedback = toVoiceFeedback(hearings, request.language);
    const weak = soundFindings(hearings, request.language);
    // A drill take names no target: what the model explained on this attempt is not paid for twice (W9).
    const memoryId = target === null ? request.explainMemoryId : null;
    const known = memoryId ? await this.memory.recall(memoryId, weak.map(missKey)) : new Set<string>();
    const asked = weak.map(
      (finding) => request.explain && (!target || !verdict || worthExplaining(finding, target, verdict)) && !known.has(missKey(finding)),
    );
    const explainedHere = weak.map(() => false);
    let targetExplained = false;
    let language: string | null = null;
    const explanationLanguage = async () =>
      (language ??= request.explanationLanguage || ((await this.languages.of(request)) ?? 'en'));
    if (asked.some(Boolean)) {
      const explained = await this.explainer.explain({
        capability: PRONUNCIATION_EXPLAIN.code,
        context,
        targetLanguage: request.language,
        explanationLanguage: await explanationLanguage(),
        sounds: weak.filter((_, i) => asked[i]),
        what: 'a sentence',
      });
      calls.push(explained.call);
      const lines = explained.explanations ?? explained.fromBase;
      if (lines) {
        feedback = withSoundExplanations(feedback, lines, asked);
        asked.forEach((a, i) => (explainedHere[i] = a));
        if (memoryId && explained.explanations) await this.memory.remember(memoryId, weak.filter((_, i) => asked[i]).map(missKey));
      }
      // Only the model's own word counts as explained: the base's line leaves it to try next take.
      if (explained.explanations) targetExplained = target !== null && weak.some((f, i) => asked[i] && isOfTarget(f, target));
    }
    // A remark the model was not asked about (the diagnostic, a miss already explained) is the
    // base's line in the learner's language, not the inventory's English note (plan 91, 1.8-39).
    const rest = explainedHere.map((done) => !done);
    if (rest.some(Boolean)) {
      const lines = await this.explainer.fromBase({
        targetLanguage: request.language,
        explanationLanguage: await explanationLanguage(),
        sounds: weak.filter((_, i) => rest[i]),
      });
      if (lines) feedback = withSoundExplanations(feedback, lines, rest);
    }
    return {
      status: 'ok',
      feedback,
      ...(verdict ? { target: { ...verdict, explained: targetExplained } } : {}),
      envelope: take.envelope,
      aiCallIds: calls.map((c) => c.recorded.callId),
    };
  }

  /** The sentence's sounds, as a nicety: a lexicon that cannot be read leaves the words without them. */
  private async soundsOf(request: SentenceCheckRequest, heard: SpeechResult): Promise<WordSounds[] | null> {
    if (!heard.pronunciation) return null;
    try {
      return await this.passageSounds.of(request.language, request.sentence, heard.pronunciation.words, 'fluent');
    } catch (err) {
      this.logger.warn(`Sounds of a sentence not measured: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  }

  /**
   * The take as a speech model hears it — cut to its voice (plan 95, step 13a), with what was cut
   * from the front and how much voice is left (null: not judged, sent whole) — unless missing,
   * not ready or too quiet to be heard.
   */
  private async take(
    assetId: string,
  ): Promise<{ wav: Uint8Array; leadMs: number; speechMs: number | null; envelope: TakeEnvelope | null } | { errorCode: string }> {
    let audio;
    try {
      audio = await this.recordings.fetch(assetId);
    } catch (err) {
      this.logger.warn(`Take ${assetId} unreadable: ${err instanceof Error ? err.message : String(err)}`);
      return { errorCode: 'recording_unreadable' };
    }
    if (audio.kind === 'missing') return { errorCode: 'recording_missing' };
    if (audio.kind === 'pending') return { errorCode: 'recording_not_ready' };
    const level = recordingLevel(audio.wav);
    if (!audible(level)) {
      this.logger.warn(`Take ${assetId} inaudible: voice ${level!.speechDb} dBFS, ${level!.contrastDb} dB over its noise`);
      return { errorCode: 'recording_inaudible' };
    }
    const trimmed = trimTake(audio.wav);
    const envelope = takeEnvelope(audio.wav);
    return trimmed ? { ...trimmed, envelope } : { wav: audio.wav, leadMs: 0, speechMs: null, envelope };
  }
}

/**
 * The sounds with the target words' weak ones read in the target's context: a word in its carrier
 * frame is held to the single-word thresholds (§5.5a), the frame around it to running speech's.
 */
function inContext(
  target: SoundTarget,
  scored: readonly { text: string }[],
  sounds: WordSounds[] | null,
): WordSounds[] | null {
  if (!sounds || target.context === 'fluent') return sounds;
  return sounds.map((s, j) =>
    target.words.includes(lexicalWord(scored[j]?.text ?? '')) ? { ...s, weak: weakSounds(s.alignment, target.context, false) } : s,
  );
}

/** One kind of miss on one word: what the trainer's memory of explained misses is keyed by. */
function missKey(finding: SoundToExplain): string {
  return `${lexicalWord(finding.word)}:${finding.family}:${finding.symbols.join('+')}`;
}

/** A remark on the target's family in a target word. */
function isOfTarget(finding: SoundToExplain, target: SoundTarget): boolean {
  return finding.family === target.family && target.words.includes(lexicalWord(finding.word));
}

/**
 * Whether a remark goes to the model: any remark beside the target, as in the drill; the target's
 * miss once per kind of miss on the element (§5.5a).
 */
function worthExplaining(finding: SoundToExplain, target: SoundTarget, verdict: TargetVerdict): boolean {
  if (!isOfTarget(finding, target)) return true;
  return verdict.measured && !verdict.passed && !target.explained.includes(verdict.weakest.key!);
}

/** What the ledger tells the takes apart by. */
function surfaceOf(request: SentenceCheckRequest): string {
  if (request.sessionId !== null) return SOUND_SESSION_SURFACE;
  return request.wordCheck ? WORD_CHECK_SURFACE : SENTENCE_CHECK_SURFACE;
}

/** The school when there is one, else the learner under their own plan. */
function payerOf(request: SentenceCheckRequest): Payer {
  return request.schoolId === null ? { type: 'user', id: request.userId } : { type: 'workspace', id: request.schoolId };
}

/** A call that reached no usable answer: refused on purpose, or failed. */
function notAnswered<R>(failure: GatewayFailureOf<R>, aiCallIds: string[]): SentenceCheckOutcome {
  switch (failure.kind) {
    case 'disabled':
      return { status: 'refused', reason: 'not_available', retryAfterMs: null };
    case 'refused':
      return failure.code === 'quota_exhausted'
        ? { status: 'refused', reason: 'pool_empty', retryAfterMs: null, ...periodEndOf(failure.periodEnd) }
        : { status: 'refused', reason: 'not_available', retryAfterMs: null };
    case 'gate_unavailable':
    case 'unavailable':
      return { status: 'failed', errorCode: failure.kind, aiCallIds };
    case 'error':
      return { status: 'failed', errorCode: failure.error.code, aiCallIds };
  }
}
