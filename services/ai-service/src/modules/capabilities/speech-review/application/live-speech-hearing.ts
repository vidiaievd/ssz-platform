import { setTimeout as sleep } from 'node:timers/promises';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { AiGateway, type AdmissionFailure, type GatewaySpeechCall } from '../../../gateway/application/ai-gateway.js';
import type { CallContext } from '../../../ledger/domain/ai-call.js';
import type { LlmErrorCode } from '../../../providers/domain/llm-error.js';
import { audible, recordingLevel } from '../../../providers/domain/recording-level.js';
import type { HeardWord } from '../../../providers/domain/speech-result.js';
import { MIN_SPEECH_MS, shiftSpeechResult, trimTake } from '../../../providers/domain/take-trim.js';
import { compareHearings, MADE_OUT_SHARE, type ComparedWord } from '../domain/compare-hearings.js';
import { SPEECH_REVIEW_HEARING, SPEECH_REVIEW_SECOND_HEARING } from '../speech-review.capability.js';

/** Why nothing can be said about a take: it is neither a mistake nor a zero (Р4). */
export type UnclearReason =
  /** No voice stands out of the noise; no recognizer was asked. */
  | 'inaudible'
  /** A click or a breath, not a word; no recognizer was asked. */
  | 'no_speech'
  /** Too few words heard alike by both — one of them hearing nothing included. */
  | 'too_little_agreed';

export type LiveHearing =
  | { kind: 'made_out'; words: ComparedWord[]; marked: string; share: number; aiCallIds: string[] }
  /** The learner is asked to record again; `words` is whatever was heard. */
  | { kind: 'unclear'; reason: UnclearReason; words: ComparedWord[]; share: number; aiCallIds: string[] }
  /** The payer may not ask, or an agent is off. `periodEnd` — when a spent allowance renews. */
  | { kind: 'refused'; cause: string; periodEnd: Date | null; aiCallIds: string[] }
  /** A recognizer did not answer. One hearing alone is not reviewed. */
  | { kind: 'failed'; errorCode: string; aiCallIds: string[] };

type Listened =
  | { kind: 'heard'; words: HeardWord[]; modelId: string; callId: string }
  | { kind: 'refused'; cause: string; periodEnd: Date | null; callId: string }
  | { kind: 'failed'; errorCode: string; callId: string };

/**
 * Pauses before asking a busy recognizer again; a token for tests. The sidecar hears one recording
 * at a time and turns away what does not fit its line, Azure's free tier answers a burst with 429.
 * Nobody watches a spinner here — the work is handed in — so waiting beats giving the review up.
 */
export const HEARING_WAITS_MS = Symbol('HEARING_WAITS_MS');
const DEFAULT_WAITS_MS = [3_000, 5_000, 10_000, 15_000, 30_000];

/** Failures that pass by themselves. A timeout is not one: the same recording would take as long again. */
const PASSING: ReadonlySet<LlmErrorCode> = new Set<LlmErrorCode>(['overloaded', 'rate_limited', 'unavailable']);

/**
 * One take of a live answer heard by both recognizers at once and compared (plan 104, К2).
 *
 * A take without a voice in it is told apart before anyone is asked. The second recognizer, paid by
 * the second, gets the take without the silence around the voice; the first gets it whole: cut
 * close, NB-Whisper made up an ending in 3 short takes of 13 (*… fra stasjonen* «det er ikke sånn
 * at det er»), and an answer heard well came out unclear. Neither recognizer gets the example answer or the
 * situation — primed with either, it would hear it. Both are checked against the switch and the
 * tariff first, so the paid one is not asked when the other cannot be.
 *
 * Never throws for a model's failure; what a failed or refused hearing means for the work is the
 * review's to decide.
 */
@Injectable()
export class LiveSpeechHearing {
  private readonly logger = new Logger(LiveSpeechHearing.name);

  constructor(
    private readonly gateway: AiGateway,
    @Optional() @Inject(HEARING_WAITS_MS) private readonly waitsMs: number[] = DEFAULT_WAITS_MS,
  ) {}

  /** `wav` — media's `speech` variant of the take; `language` — the course's (`nb`). */
  async hear(context: CallContext, language: string, wav: Uint8Array): Promise<LiveHearing> {
    if (!audible(recordingLevel(wav))) return unasked('inaudible');
    const take = trimTake(wav);
    if (take && take.speechMs < MIN_SPEECH_MS) return unasked('no_speech');

    const agents = [SPEECH_REVIEW_HEARING.code, SPEECH_REVIEW_SECOND_HEARING.code] as const;
    for (const agent of agents) {
      const admitted = await this.gateway.admits(agent, context.payer);
      if (admitted.isFail) return notAdmitted(admitted.error);
    }

    const [first, second] = await Promise.all([
      this.listen(agents[0], context, language, wav),
      this.listen(agents[1], context, language, take?.wav ?? wav, take?.leadMs),
    ]);
    const aiCallIds = [first.callId, second.callId];
    for (const listened of [first, second]) {
      if (listened.kind === 'refused') return { kind: 'refused', cause: listened.cause, periodEnd: listened.periodEnd, aiCallIds };
    }
    for (const listened of [first, second]) {
      if (listened.kind === 'failed') return { kind: 'failed', errorCode: listened.errorCode, aiCallIds };
    }
    const heard = [first, second].filter((l) => l.kind === 'heard');
    if (heard[0]!.modelId === heard[1]!.modelId) {
      this.logger.error(`Both hearings came from model ${heard[0]!.modelId}: bind ${agents.join(' and ')} to different ones`);
      return { kind: 'failed', errorCode: 'same_recognizer', aiCallIds };
    }

    const { words, marked, share } = compareHearings(heard[0]!.words, heard[1]!.words);
    return share < MADE_OUT_SHARE
      ? { kind: 'unclear', reason: 'too_little_agreed', words, share, aiCallIds }
      : { kind: 'made_out', words, marked, share, aiCallIds };
  }

  /** `leadMs` — what was cut from the front of `wav`: the words' times are put back on the whole take. */
  private async listen(agent: string, context: CallContext, language: string, wav: Uint8Array, leadMs = 0): Promise<Listened> {
    for (let round = 0; ; round++) {
      const call = await this.gateway.callSpeech(agent, context, {
        audio: { format: 'wav', data: wav },
        referenceText: null,
        language,
        pronunciation: false,
      });
      const wait = this.waitsMs[round];
      if (wait === undefined || !busy(call)) return listenedOf(call, leadMs);
      this.logger.warn(`${agent} is busy (call ${call.recorded.callId}); asking again in ${wait} ms`);
      await sleep(wait);
    }
  }
}

function unasked(reason: UnclearReason): LiveHearing {
  return { kind: 'unclear', reason, words: [], share: 0, aiCallIds: [] };
}

function notAdmitted(failure: AdmissionFailure): LiveHearing {
  // The tariff could not be read: an outage of ours, not the learner's allowance.
  if (failure.kind === 'gate_unavailable') return { kind: 'failed', errorCode: failure.kind, aiCallIds: [] };
  const refused = failure.kind === 'refused';
  return {
    kind: 'refused',
    cause: refused ? failure.code : failure.kind,
    periodEnd: (refused ? failure.periodEnd : null) ?? null,
    aiCallIds: [],
  };
}

/** Whether the model may well answer a little later: it, or its breaker, turned the call away. */
function busy({ routed }: GatewaySpeechCall): boolean {
  if (routed.isOk) return false;
  const failure = routed.error;
  if (failure.kind === 'error') return PASSING.has(failure.error.code);
  return failure.kind === 'unavailable' && failure.attempts.some((a) => a.reason === 'breaker_open');
}

function listenedOf({ routed, recorded }: GatewaySpeechCall, leadMs: number): Listened {
  const { callId } = recorded;
  if (routed.isOk) {
    const { words } = shiftSpeechResult(routed.value.result, leadMs);
    return { kind: 'heard', words, modelId: routed.value.model.model.id, callId };
  }
  const failure = routed.error;
  switch (failure.kind) {
    case 'disabled':
      return { kind: 'refused', cause: failure.kind, periodEnd: null, callId };
    case 'refused':
      return { kind: 'refused', cause: failure.code, periodEnd: ('periodEnd' in failure ? failure.periodEnd : null) ?? null, callId };
    case 'gate_unavailable':
    case 'unavailable':
      return { kind: 'failed', errorCode: failure.kind, callId };
    case 'error':
      // No word heard in a voice (1.8-79): a failed call to the router, an answer here — the take is unclear.
      if (failure.error.code === 'invalid_response' && failure.raw?.words.length === 0) {
        return { kind: 'heard', words: [], modelId: failure.model.model.id, callId };
      }
      return { kind: 'failed', errorCode: failure.error.code, callId };
  }
}
