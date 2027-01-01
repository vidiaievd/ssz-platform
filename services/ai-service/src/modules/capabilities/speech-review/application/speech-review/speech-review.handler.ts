import { setTimeout as sleep } from 'node:timers/promises';
import { Inject, Logger, Optional } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AiGateway, type GatewayCall } from '../../../../gateway/application/ai-gateway.js';
import type { CallContext } from '../../../../ledger/domain/ai-call.js';
import { ExplanationLanguage } from '../../../application/explanation-language.js';
import { AtomCatalogResolver } from '../../../grammar-atoms/application/atom-catalog.resolver.js';
import type { AtomCatalog } from '../../../grammar-atoms/domain/atom-catalog.js';
import { AdvisoryWriter, type AdvisoryReviewOutcome } from '../../../review-advisory/application/advisory-writer.js';
import { SELF_STUDY_ADVISORY_SURFACE, settlementOf, UNASKABLE_SKIPS } from '../../../review-advisory/application/call-settlement.js';
import {
  ADVISORY_ATTEMPTS_CLIENT,
  type AdvisoryToWrite,
  type IAdvisoryAttemptsClient,
} from '../../../review-advisory/application/ports/advisory-attempts.client.js';
import { LearnerPayerResolver } from '../../../review-direct/application/learner-payer.resolver.js';
import { commentLanguage, languageName } from '../../../review-draft/domain/comment-language.js';
import { RECORDING_AUDIO_SOURCE, type IRecordingAudioSource } from '../../../voice-review/application/ports/recording-audio.source.js';
import { DEFAULT_RECORDING_WAITS_MS, fetchRecordings } from '../../../voice-review/application/recordings.js';
import {
  toSpeechReview,
  toSpeechReviewInput,
  unheardReview,
  type HeardPrompt,
  type SpeechReviewInput,
} from '../../domain/speech-review.js';
import type { SpeechSubject } from '../../domain/speech-subject.js';
import { speechReviewRequest } from '../../prompts/prompts.js';
import { SPEECH_REVIEW } from '../../speech-review.capability.js';
import { busy, DEFAULT_WAITS_MS, SPEECH_REVIEW_WAITS_MS } from '../busy.js';
import { LiveSpeechHearing, notAdmitted, type LiveHearing } from '../live-speech-hearing.js';
import { SpeechReviewCommand } from './speech-review.command.js';

/** Pauses between asks for recordings media is still converting; a token for tests. */
export const SPEECH_RECORDING_WAITS_MS = Symbol('SPEECH_RECORDING_WAITS_MS');

type NotHeard = Extract<LiveHearing, { kind: 'refused' | 'failed' }>;

/**
 * An advisory review of a live answer — a monologue or a dialogue of a learner without a school
 * (plan 104, К3): the prompts and their takes from exercise-engine → every take heard by two
 * recognizers (`LiveSpeechHearing`) → one call to a language model over the answers made out →
 * the remarks that stand on words both heard, the marks and the speech tasks onto the attempt's
 * advisory record, where the engine adds up the points and suggests a rating.
 *
 * As `AdvisoryReviewHandler`: the attempt is closed already, nothing here closes or scores it, and
 * every way out settles the record so the learner's screen stops waiting. An answer nobody could
 * make out is not a failure — it goes back as `unclear`, and with none made out the model is not
 * asked at all. One recognizer failing is: a review of part of the work would read as the whole.
 *
 * The model and the switch are asked about before anything is paid for; the hearings are the dear
 * part, so a busy model is asked again after a pause, and one unusable answer is asked for once more.
 */
@CommandHandler(SpeechReviewCommand)
export class SpeechReviewHandler implements ICommandHandler<SpeechReviewCommand, AdvisoryReviewOutcome> {
  private readonly logger = new Logger(SpeechReviewHandler.name);

  constructor(
    private readonly gateway: AiGateway,
    private readonly payers: LearnerPayerResolver,
    @Inject(ADVISORY_ATTEMPTS_CLIENT) private readonly attempts: IAdvisoryAttemptsClient,
    @Inject(RECORDING_AUDIO_SOURCE) private readonly recordings: IRecordingAudioSource,
    private readonly hearing: LiveSpeechHearing,
    private readonly languages: ExplanationLanguage,
    private readonly atomCatalogs: AtomCatalogResolver,
    private readonly writer: AdvisoryWriter,
    @Optional() @Inject(SPEECH_RECORDING_WAITS_MS) private readonly recordingWaitsMs: number[] = DEFAULT_RECORDING_WAITS_MS,
    @Optional() @Inject(SPEECH_REVIEW_WAITS_MS) private readonly waitsMs: number[] = DEFAULT_WAITS_MS,
  ) {}

  async execute({ attemptId }: SpeechReviewCommand): Promise<AdvisoryReviewOutcome> {
    const found = await this.attempts.getSpeechSubject(attemptId);
    if (!found) return { kind: 'skipped', reason: 'attempt_not_found' };
    // Advisory is for a learner without a school; a school's work has its own reviewers.
    if (found.schoolId !== null) return { kind: 'skipped', reason: 'school_work' };
    if (found.skip) {
      const cause = found.skip.toLowerCase();
      if (UNASKABLE_SKIPS.has(found.skip)) return this.writer.settle(attemptId, { status: 'failed', errorCode: cause }, null);
      return { kind: 'skipped', reason: cause };
    }
    const { subject, userId } = found;
    if (!subject) return { kind: 'skipped', reason: 'no_subject' };
    if (!subject.ai.on) return this.writer.settle(attemptId, { status: 'failed', errorCode: 'ai_off' }, null);

    const context: CallContext = {
      payer: await this.payers.resolve({ userId }),
      actor: { userId, role: null },
      surface: SELF_STUDY_ADVISORY_SURFACE,
    };
    const admitted = await this.gateway.admits(SPEECH_REVIEW.code, context.payer);
    if (admitted.isFail) return this.writer.settle(attemptId, unreviewed(notAdmitted(admitted.error)), null);

    const takes = await fetchRecordings(this.recordings, subject.prompts, this.recordingWaitsMs);
    if (takes.kind !== 'ready') {
      return this.writer.settle(attemptId, { status: 'failed', errorCode: `recording_${takes.kind}` }, null);
    }

    const heard = await this.hearAll(attemptId, context, subject, takes.wavs);
    if (!Array.isArray(heard)) return this.writer.settle(attemptId, unreviewed(heard), null);
    if (heard.every((h) => h.marked === null)) {
      return this.writer.settle(attemptId, { status: 'ready', ...unheardReview(heard) }, null);
    }

    const explanation = await this.languages.of({ schoolId: null, userId });
    const target = languageName(subject.targetLanguage);
    const input = toSpeechReviewInput(subject, heard, { target, comment: commentLanguage(explanation, target) });
    const catalog = await this.atomCatalogs.forLearner({ userId, courseId: found.courseId, language: explanation ?? 'en' });

    const call = await this.ask(context, input, catalog);
    const { advisory, meta } = settlementOf(SPEECH_REVIEW.code, context, call, (data) => {
      const { review, tally } = toSpeechReview(data, input, heard, catalog);
      this.logger.log(
        `Attempt ${attemptId}: ${tally.kept} remark(s) kept; dropped ${tally.contested} on words heard differently, ` +
          `${tally.not_in_answer} not in the answer, ${tally.sounds_the_same} that sound the same, ${tally.no_correction} without a correction`,
      );
      return { status: 'ready', ...review };
    });
    return this.writer.settle(attemptId, advisory, meta);
  }

  /** The takes one after another — the sidecar hears one at a time — up to the first that cannot be heard. */
  private async hearAll(
    attemptId: string,
    context: CallContext,
    subject: SpeechSubject,
    wavs: ReadonlyMap<string, Uint8Array>,
  ): Promise<HeardPrompt[] | NotHeard> {
    const heard: HeardPrompt[] = [];
    for (const prompt of subject.prompts) {
      const hearing = await this.hearing.hear(context, subject.targetLanguage, wavs.get(prompt.itemId)!);
      if (hearing.kind === 'refused' || hearing.kind === 'failed') return hearing;
      const madeOut = hearing.kind === 'made_out';
      this.logger.log(
        `Attempt ${attemptId}, prompt ${prompt.itemId}: ${madeOut ? 'made out' : `unclear (${hearing.reason})`}, ` +
          `${Math.round(hearing.share * 100)} % of ${hearing.words.length} words heard alike`,
      );
      heard.push({ prompt, marked: madeOut ? hearing.marked : null, words: hearing.words });
    }
    return heard;
  }

  /** The review itself. A busy model is waited for; an answer that cannot be used is asked for once more. */
  private async ask(context: CallContext, input: SpeechReviewInput, catalog: AtomCatalog): Promise<GatewayCall> {
    let unusable = 0;
    for (let round = 0; ; round++) {
      const call = await this.gateway.call(SPEECH_REVIEW.code, context, (version) => speechReviewRequest(version, input, catalog));
      const wait = this.waitsMs[round];
      if (busy(call) && wait !== undefined) {
        this.logger.warn(`speech_review is busy (call ${call.recorded.callId}); asking again in ${wait} ms`);
        await sleep(wait);
        continue;
      }
      const { routed } = call;
      const refused = routed.isFail && routed.error.kind === 'error' && routed.error.error.code === 'invalid_response';
      if (!refused || ++unusable > 1) return call;
      this.logger.warn(`speech_review answered unusably (call ${call.recorded.callId}); asking once more`);
    }
  }
}

/** A hearing — or the review itself — that did not take place, as the record keeps it. */
function unreviewed(failure: NotHeard): AdvisoryToWrite {
  return failure.kind === 'refused'
    ? { status: 'refused', reason: failure.cause, availableAt: failure.periodEnd }
    : { status: 'failed', errorCode: failure.errorCode };
}
