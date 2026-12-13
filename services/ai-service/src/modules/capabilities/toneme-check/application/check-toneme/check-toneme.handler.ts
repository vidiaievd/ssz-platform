import { randomUUID } from 'node:crypto';
import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { Payer } from '../../../../access/domain/payer.js';
import { AiGateway, type GatewayFailureOf } from '../../../../gateway/application/ai-gateway.js';
import type { CallContext } from '../../../../ledger/domain/ai-call.js';
import {
  PITCH_TRACKER,
  type IPitchTracker,
  type PitchSpan,
} from '../../../../pronunciation/application/ports/pitch-tracker.js';
import {
  PRONUNCIATION_LEXICON_READER,
  type IPronunciationLexiconReader,
} from '../../../../pronunciation/application/ports/pronunciation-lexicon.reader.js';
import { alignWord, tonemeOfVariants, type LexiconVariant } from '../../../../pronunciation/domain/align-word.js';
import { soundAtomId } from '../../../../pronunciation/domain/sound-remarks.js';
import { hasSoundInventory } from '../../../../pronunciation/domain/sound-inventory.js';
import {
  compareToneme,
  LEARNER_TONEME_BOUNDS,
  melodySpan,
} from '../../../../pronunciation/domain/toneme-comparison.js';
import { frameRange, frameSpans } from '../../../../pronunciation/domain/frame-range.js';
import { measureToneme, POST_TAIL_MS, tonemeWindow } from '../../../../pronunciation/domain/toneme-feature.js';
import {
  stressedChange,
  syllableArrows,
  syllableLabels,
  type TonemeSyllables,
} from '../../../../pronunciation/domain/toneme-syllables.js';
import type { AlignedSound } from '../../../../pronunciation/domain/align-word.js';
import { lexicalWords } from '../../../../providers/domain/lexical.js';
import { audible, recordingLevel } from '../../../../providers/domain/recording-level.js';
import { wavDurationMs } from '../../../../providers/domain/wav.js';
import { carrierOf, wordAt } from '../../../reference-synthesis/domain/reference-clip.js';
import {
  RECORDING_AUDIO_SOURCE,
  type IRecordingAudioSource,
} from '../../../voice-review/application/ports/recording-audio.source.js';
import type { StoredReference } from '../../domain/stored-reference.js';
import type { TonemeCheckOutcome, TonemeCheckRefusal } from '../../domain/toneme-check.js';
import { TONEME_CHECK } from '../../toneme-check.capability.js';
import { REFERENCE_CLIP_SOURCE, type IReferenceClipSource } from '../ports/reference-clip.source.js';
import {
  TONEME_MEASUREMENT_RECORDER,
  type ITonemeMeasurementRecorder,
  type TonemeMeasurement,
} from '../ports/toneme-measurement.recorder.js';
import { SOUND_SESSION_LIMITER, type ISoundSessionLimiter } from '../../../sound-session/application/ports/sound-session.limiter.js';
import { SOUND_SESSION_SURFACE } from '../../../sound-session/domain/sound-session.js';
import { CheckTonemeCommand, type TonemeCheckRequest } from './check-toneme.command.js';
import { dictionaryVariants } from '../../../../pronunciation/domain/dictionary-variants.js';
import { WORD_HEARING, type IWordHearing } from '../../../../pronunciation/application/ports/word-hearing.js';
import { heardWord, TRUSTED_TAKE_WORD_ACCURACY } from '../../../../pronunciation/domain/word-hearing.js';

/** Where a toneme check is paid from: a pronunciation drill (plan 88, step 8.3, Q15). */
export const PRONUNCIATION_DRILL_SURFACE = 'pronunciation_drill';

/**
 * Below this Azure's accuracy on the word, the take is another word, not the word said badly.
 * With the carrier as its reference text Azure always lays the word's sounds over the take, so
 * a take of «lampe» came back as «bønner» at accuracy 0 and got a toneme verdict. The owner's
 * own takes of the right word scored 46–100 (25.11); a wrong word of his scored 38 and is still
 * judged — a tighter floor waits for several speakers (OQ-109). Since OQ-151 the floor holds only
 * when the second hearing could not answer; otherwise a take below `TRUSTED_TAKE_WORD_ACCURACY` is
 * judged only if NB-Whisper heard the word.
 */
export const MIN_TAKE_WORD_ACCURACY = 20;

type Refused = Extract<TonemeCheckOutcome, { status: 'refused' }>;
type Failed = Extract<TonemeCheckOutcome, { status: 'failed' }>;

/**
 * A learner's toneme against the reference of the same word (plan 88, step 8.3): the take of the
 * carrier sentence (Q14) heard by Pronunciation Assessment under the payer's `ai.practice`, the
 * word's sounds named by the lexicon, the stressed vowel's F0 measured by the learner's bounds and
 * compared with the reference's stored score (Q16). Both melodies come back whatever the verdict.
 *
 * Everything that costs nothing is checked before the one paid call: the word, the lexicon, the
 * reference, the take and its level. Beside the verdict, the voices' ranges in the carrier are
 * measured and every measured take is kept in `toneme_measurements` (step 9.5, OQ-2 variant A) —
 * the verdict stays on the raw score. Nothing else is written but the ledger — no atom is marked here;
 * the drill marks `nb:tone` after several `other_tone` takes (Q4). A pronunciation session's take
 * (`sessionId`, plan 86 step 14.1) is paid from `pronunciation_session` and counted against the
 * session's takes, just before the call.
 *
 * Another word of as many sounds is heard «as» the word under the carrier (1.8-151): beside the paid
 * call the take goes to a second, unprimed hearing (NB-Whisper, free), and a take Azure is not sure of
 * (below `TRUSTED_TAKE_WORD_ACCURACY`) is judged only when that hearing wrote the word down (OQ-151 (в)).
 * A hearing that fails leaves Azure's floor alone, as before.
 */
@CommandHandler(CheckTonemeCommand)
export class CheckTonemeHandler implements ICommandHandler<CheckTonemeCommand, TonemeCheckOutcome> {
  private readonly logger = new Logger(CheckTonemeHandler.name);

  constructor(
    private readonly gateway: AiGateway,
    @Inject(PRONUNCIATION_LEXICON_READER) private readonly lexicon: IPronunciationLexiconReader,
    @Inject(PITCH_TRACKER) private readonly pitch: IPitchTracker,
    @Inject(RECORDING_AUDIO_SOURCE) private readonly recordings: IRecordingAudioSource,
    @Inject(REFERENCE_CLIP_SOURCE) private readonly references: IReferenceClipSource,
    @Inject(SOUND_SESSION_LIMITER) private readonly sessions: ISoundSessionLimiter,
    @Inject(TONEME_MEASUREMENT_RECORDER) private readonly measurements: ITonemeMeasurementRecorder,
    @Inject(WORD_HEARING) private readonly hearing: IWordHearing,
  ) {}

  async execute({ request }: CheckTonemeCommand): Promise<TonemeCheckOutcome> {
    const words = lexicalWords(request.word);
    if (words.length !== 1) return refused('not_a_word');
    const word = words[0]!;
    const carrier = carrierOf(request.language, word);
    if (!carrier || !hasSoundInventory(request.language)) return refused('language_not_supported');

    let variants: LexiconVariant[];
    try {
      variants = dictionaryVariants((await this.lexicon.variantsOf(request.language, [word])).get(word) ?? []);
    } catch (err) {
      this.logger.warn(`Lexicon unreadable for a toneme of «${word}»: ${messageOf(err)}`);
      return failed('lexicon_unavailable');
    }
    if (variants.length === 0) return refused('not_in_lexicon');
    const tone = tonemeOfVariants(variants);
    if (tone === 'ambiguous') return refused('tone_ambiguous');
    if (tone === null) return refused('no_toneme');

    const reference = await this.reference(request.referenceAssetId, word, tone);
    if ('status' in reference) return reference;
    const take = await this.take(request.recordingAssetId);
    if (!(take instanceof Uint8Array)) return take;

    if (request.sessionId !== null && !(await this.sessions.take(request.sessionId))) return refused('session_limit');

    const context: CallContext = {
      payer: payerOf(request),
      actor: { userId: request.userId, role: 'student' },
      surface: request.sessionId !== null ? SOUND_SESSION_SURFACE : PRONUNCIATION_DRILL_SURFACE,
      subject: request.exerciseId ? { exerciseId: request.exerciseId, checkId: randomUUID() } : null,
    };
    // Started beside the paid call, so the answer is hardly later; read only when Azure is unsure.
    const hearing = this.hear(take, request.language, word);
    const heard = await this.gateway.callSpeech(TONEME_CHECK.code, context, {
      audio: { format: 'wav', data: take },
      referenceText: carrier.sentence,
      language: request.language,
      pronunciation: true,
    });
    const aiCallIds = [heard.recorded.callId];
    if (heard.routed.isFail) return notAnswered(heard.routed.error, aiCallIds);

    const scored = wordAt(heard.routed.value.result.pronunciation?.words ?? [], carrier.wordIndex, word);
    const unheard = (reason: Extract<TonemeCheckOutcome, { status: 'unheard' }>['reason']): TonemeCheckOutcome => ({
      status: 'unheard',
      reason,
      accuracy: scored?.accuracy ?? null,
      aiCallIds,
    });
    if (!scored || scored.phonemes.length === 0) return unheard('word_not_heard');
    if (scored.accuracy < TRUSTED_TAKE_WORD_ACCURACY) {
      const heardByWhisper = await hearing;
      if (heardByWhisper === false) return unheard('word_not_heard');
      if (heardByWhisper === null && scored.accuracy < MIN_TAKE_WORD_ACCURACY) return unheard('word_not_heard');
    }
    const alignment = alignWord({ text: scored.text, error: scored.error, phonemes: scored.phonemes }, variants);
    // The toneme's variant must be what was said: a homograph of another toneme is another word.
    if (alignment.status !== 'aligned' || alignment.tone !== tone) return unheard('sounds_not_aligned');
    const window = tonemeWindow(alignment.sounds, alignment.primaryIndex);
    const learnerSpan = melodySpan(alignment.sounds, alignment.primaryIndex);
    if (!window || !learnerSpan) return unheard('no_toneme_window');

    // Both melodies start at the stressed vowel, as the toneme window does: one span gives the measure too.
    const referenceSpan: PitchSpan = {
      startMs: reference.stored.stressedVowel.startMs,
      endMs: reference.stored.wordSpan.endMs + POST_TAIL_MS,
    };
    // The carrier's words beside the word, for the voices' ranges (step 9.5): the take's as Azure
    // timed them; the reference's only when its self-check kept none (a clip kept before 9.5).
    const first = alignment.sounds[0]!;
    const last = alignment.sounds[alignment.sounds.length - 1]!;
    const learnerFrame = frameSpans(
      heard.routed.value.result.words,
      { startMs: first.startMs, endMs: last.startMs + last.durationMs },
      wavDurationMs(take),
    );
    const referenceFrame = reference.stored.frameRange === null ? referenceFrameOf(reference) : [];
    let learnerCurves, referenceCurves;
    try {
      [learnerCurves, referenceCurves] = await Promise.all([
        this.pitch.track(Buffer.from(take), [learnerSpan, ...learnerFrame]),
        this.pitch.track(Buffer.from(reference.wav), [referenceSpan, ...referenceFrame]),
      ]);
    } catch (err) {
      this.logger.warn(`Pitch of a take of «${word}» not tracked: ${messageOf(err)}`);
      return failed('pitch_unavailable', aiCallIds);
    }
    const learnerCurve = learnerCurves.curves[0]!;
    const learner = measureToneme(learnerCurve, learnerCurves.stepMs, window, LEARNER_TONEME_BOUNDS);
    const comparison = compareToneme({ tone, learner, referenceScore: reference.stored.score });
    const range = {
      learner: frameRange(learnerCurves.curves.slice(1)),
      reference: reference.stored.frameRange ?? frameRange(referenceCurves.curves.slice(1)),
    };

    await this.keep({
      aiCallId: heard.recorded.callId,
      language: request.language,
      word,
      tone,
      learnerScore: learner?.score ?? null,
      learnerFrameRange: range.learner,
      referenceScore: reference.stored.score,
      referenceFrameRange: range.reference,
      referenceVoice: reference.stored.voice,
      verdict: comparison.verdict.kind,
      sessionId: request.sessionId,
      measuredAt: new Date(),
    });

    return {
      status: 'ok',
      word,
      sentence: carrier.sentence,
      accuracy: scored.accuracy,
      comparison: { ...comparison, frameRange: range },
      melody: {
        stepMs: learnerCurves.stepMs,
        learner: learnerCurve.points,
        reference: referenceCurves.curves[0]!.points,
      },
      syllables: syllablesOf({
        word,
        sounds: alignment.sounds,
        primaryIndex: alignment.primaryIndex!,
        stepMs: learnerCurves.stepMs,
        learner: learnerCurve.points,
        reference: referenceCurves.curves[0]!.points,
        referenceStressedMs: reference.stored.stressedVowel.endMs - reference.stored.stressedVowel.startMs,
        learnerScore: learner?.score ?? null,
        referenceScore: reference.stored.score,
      }),
      atomRef:
        comparison.verdict.kind === 'other_tone'
          ? { atomType: 'sound', atomId: soundAtomId(request.language, 'tone') }
          : null,
      aiCallIds,
    };
  }

  /**
   * Whether the second hearing wrote the word down; null when it could not answer (down, slow, no
   * recogniser for the language) — the take is then left to Azure's floor. Never rejects.
   */
  private async hear(take: Uint8Array, language: string, word: string): Promise<boolean | null> {
    try {
      const words = await this.hearing.hear(Buffer.from(take), language);
      return heardWord(words, word, language);
    } catch (err) {
      this.logger.warn(`Second hearing of a take of «${word}» unavailable: ${messageOf(err)}`);
      return null;
    }
  }

  /** A measurement that cannot be kept costs the sample one row, never the learner the answer. */
  private async keep(measurement: TonemeMeasurement): Promise<void> {
    try {
      await this.measurements.record(measurement);
    } catch (err) {
      this.logger.warn(`Toneme measurement of «${measurement.word}» not kept: ${messageOf(err)}`);
    }
  }

  /** The word's reference and its stored check; a refusal or failure when there is none to compare with. */
  private async reference(
    assetId: string,
    word: string,
    tone: 1 | 2,
  ): Promise<{ wav: Uint8Array; stored: StoredReference } | Refused | Failed> {
    let clip;
    try {
      clip = await this.references.fetch(assetId);
    } catch (err) {
      this.logger.warn(`Reference ${assetId} unreadable: ${messageOf(err)}`);
      return failed('reference_unreadable');
    }
    switch (clip.kind) {
      case 'ready':
        // A clip of another word, or kept for a toneme the lexicon no longer gives the word.
        if (clip.reference.word !== word || clip.reference.tone !== tone) return refused('not_a_reference');
        return { wav: clip.wav, stored: clip.reference };
      case 'pending':
        return failed('reference_not_ready');
      case 'missing':
        return failed('reference_missing');
      default:
        return refused(clip.kind);
    }
  }

  /** The learner's take as a speech model hears it, unless missing, not ready or too quiet to be heard. */
  private async take(assetId: string): Promise<Uint8Array | Failed> {
    let audio;
    try {
      audio = await this.recordings.fetch(assetId);
    } catch (err) {
      this.logger.warn(`Take ${assetId} unreadable: ${messageOf(err)}`);
      return failed('recording_unreadable');
    }
    if (audio.kind === 'missing') return failed('recording_missing');
    if (audio.kind === 'pending') return failed('recording_not_ready');
    const level = recordingLevel(audio.wav);
    if (!audible(level)) {
      this.logger.warn(
        `Take ${assetId} inaudible: voice ${level!.speechDb} dBFS, ${level!.contrastDb} dB over its noise`,
      );
      return failed('recording_inaudible');
    }
    return audio.wav;
  }
}

/**
 * The carrier around the word in a reference clip whose self-check measured no range: everything
 * before and after the word. Its timed words were not kept, but outside the word a synthetic
 * clip holds only the carrier and silence, and silence is unvoiced. None when the clip's length
 * cannot be read.
 */
function referenceFrameOf(reference: { wav: Uint8Array; stored: StoredReference }): PitchSpan[] {
  const durationMs = wavDurationMs(reference.wav);
  if (durationMs === null) return [];
  const { wordSpan } = reference.stored;
  return frameSpans(
    [
      { startMs: 0, endMs: wordSpan.startMs },
      { startMs: wordSpan.endMs, endMs: durationMs },
    ],
    wordSpan,
    durationMs,
  );
}

/**
 * The two syllables of the toneme (П-25, 1.8-120): the change inside the stressed vowel — the
 * learner's by Azure's timing of it, the reference's by its stored one — and the step to the next
 * syllable from each take's toneme score, the one the verdict was given by. Null when the learner's
 * toneme was not measured or the reference's stressed vowel has too little voice.
 * 1.8-127: a learner's stressed vowel with too little voice (a short *o* in *onkel*, a take through
 * a speaker) takes the reference's first arrow — that arrow falls for either toneme and tells them
 * nothing apart — so a measured toneme is never shown without its scheme; the step is still the take's.
 */
function syllablesOf(input: {
  word: string;
  sounds: readonly AlignedSound[];
  primaryIndex: number;
  stepMs: number;
  learner: ReadonlyArray<number | null>;
  reference: ReadonlyArray<number | null>;
  referenceStressedMs: number;
  learnerScore: number | null;
  referenceScore: number;
}): TonemeSyllables | null {
  const vowel = input.sounds[input.primaryIndex]!;
  const learnerChange = stressedChange(input.learner, input.stepMs, vowel.durationMs);
  const referenceChange = stressedChange(input.reference, input.stepMs, input.referenceStressedMs);
  if (referenceChange === null || input.learnerScore === null) return null;
  const arrows = syllableArrows(
    { stressedChange: referenceChange, score: input.referenceScore },
    { stressedChange: learnerChange ?? referenceChange, score: input.learnerScore },
  );
  const syllabic = (s: AlignedSound): boolean => s.stress !== null;
  const stressedIndex = input.sounds.slice(0, input.primaryIndex).filter(syllabic).length;
  const labels = syllableLabels(input.word, stressedIndex, input.sounds.filter(syllabic).length);
  return { labels, ...arrows };
}

/** The school when there is one (Q15), else the learner under their own plan. */
function payerOf(request: TonemeCheckRequest): Payer {
  return request.schoolId === null ? { type: 'user', id: request.userId } : { type: 'workspace', id: request.schoolId };
}

function refused(reason: TonemeCheckRefusal): Refused {
  return { status: 'refused', reason };
}

function failed(errorCode: string, aiCallIds: string[] = []): Failed {
  return { status: 'failed', errorCode, aiCallIds };
}

/** A call that reached no usable answer: refused on purpose, or failed — as a rehearsal maps it. */
function notAnswered<R>(failure: GatewayFailureOf<R>, aiCallIds: string[]): Refused | Failed {
  switch (failure.kind) {
    case 'disabled':
      return refused('not_available');
    case 'refused':
      return refused(failure.code === 'quota_exhausted' ? 'pool_empty' : 'not_available');
    case 'gate_unavailable':
    case 'unavailable':
      return failed(failure.kind, aiCallIds);
    case 'error':
      return failed(failure.error.code, aiCallIds);
  }
}

const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));
