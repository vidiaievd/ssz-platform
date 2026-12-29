import { Inject, Logger, Optional } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { v5 as uuidv5 } from 'uuid';
import {
  AI_PRECHECK_CLIENT,
  type AiSentenceCheckOutcome,
  type IAiPrecheckClient,
} from '../../../../../shared/application/ports/ai-precheck-client.port.js';
import { MEDIA_ASSETS, type IMediaAssets } from '../../../../../shared/application/ports/media-assets.port.js';
import { Result } from '../../../../../shared/kernel/result.js';
import { isTheirs } from '../../../../attempts/application/services/read-aloud-recordings.js';
import { RECORDING_DISCARDER, type IRecordingDiscarder } from '../../../../sound-sessions/application/ports/sound-session.ports.js';
import { spokenEntry } from '../../../domain/spoken-entry.js';
import { READABLE_WORDS, type IReadableWords } from '../../ports/word-check.ports.js';
import { WordCheckPayer } from '../../word-check-payer.js';
import { CheckWordCommand } from './check-word.command.js';

export type CheckWordError =
  /** Unknown, deleted, or not this learner's to read. */
  | { code: 'WORD_NOT_FOUND' }
  | { code: 'WORD_NOT_IN_ENTRY' }
  | { code: 'NOTHING_TO_SAY' }
  /** No such recording — or not this learner's, or not made for this word. */
  | { code: 'RECORDING_NOT_FOUND' }
  /** media-service refused the file on ingest. */
  | { code: 'RECORDING_FAILED' }
  | { code: 'MEDIA_UNAVAILABLE' }
  | { code: 'CONTENT_UNAVAILABLE' }
  /** Who pays could not be settled: nothing was asked, nobody was charged. */
  | { code: 'PAYER_UNKNOWN' };

/** ai-service's outcome; `text` is what the take was heard against (passage 0 of the feedback). */
export type CheckWordResult = { vocabularyItemId: string; text: string } & AiSentenceCheckOutcome;

/** The media is still converting the take: the client sends the same one again. */
const NOT_READY = 'recording_not_ready';

/** Any fixed uuid: it only keeps these ids apart from other names. */
const MEMORY_NAMESPACE = '5b0c7a5e-6d0b-4c0f-9f3e-1c2f0a7d1060';

/**
 * A learner's take of a dictionary word, outside any exercise (plan 106, К3): scored word by word
 * and sound by sound by the reading drill's own check (`sentence-checks`).
 *
 * The client names the word and the take; the text comes from content-service, so this is not a
 * way to have anything at all checked. The take is checked before its id goes anywhere: this
 * learner's, made for this word, uploaded.
 *
 * Nothing moves (plan §3, rule 3): no attempt, no event, no card, and no score kept — a score says
 * how close the word was said, not whether it is known. The take is deleted whatever came of it;
 * only one media has not finished converting is left, to be sent again.
 */
@CommandHandler(CheckWordCommand)
export class CheckWordHandler implements ICommandHandler<CheckWordCommand> {
  private readonly logger = new Logger(CheckWordHandler.name);

  constructor(
    @Inject(READABLE_WORDS) private readonly words: IReadableWords,
    private readonly payers: WordCheckPayer,
    @Inject(AI_PRECHECK_CLIENT) private readonly ai: IAiPrecheckClient,
    @Inject(RECORDING_DISCARDER) private readonly discarder: IRecordingDiscarder,
    @Optional() @Inject(MEDIA_ASSETS) private readonly media: IMediaAssets | null = null,
  ) {}

  async execute(command: CheckWordCommand): Promise<Result<CheckWordResult, CheckWordError>> {
    if (this.media === null) return Result.fail({ code: 'MEDIA_UNAVAILABLE' });
    const described = await this.media.describe([command.recordingAssetId]);
    if (described.isFail) return Result.fail({ code: 'MEDIA_UNAVAILABLE' });
    const take = described.value.find((a) => a.id === command.recordingAssetId);
    if (!take || !isTheirs(take, { id: command.vocabularyItemId, userId: command.userId })) {
      return Result.fail({ code: 'RECORDING_NOT_FOUND' });
    }

    let waiting = false;
    try {
      const uploading = take.status === 'PENDING_UPLOAD' || (take.status !== 'FAILED' && take.durationMs === null);
      const result = take.status === 'FAILED' ? Result.fail<CheckWordResult, CheckWordError>({ code: 'RECORDING_FAILED' }) : await this.hear(command, uploading);
      waiting = result.isOk && result.value.status === 'failed' && result.value.errorCode === NOT_READY;
      return result;
    } finally {
      if (!waiting && !(await this.discarder.discard(command.recordingAssetId, command.userId))) {
        // The orphan sweep (plan 71) is the net: no submission ever names this take.
        this.logger.warn(`Take ${command.recordingAssetId} of word ${command.vocabularyItemId} was not deleted`);
      }
    }
  }

  private async hear(command: CheckWordCommand, uploading: boolean): Promise<Result<CheckWordResult, CheckWordError>> {
    // The learner is looking at the card: the two reads do not wait for each other.
    const [word, terms] = await Promise.all([
      this.words.read(command.vocabularyItemId, command.userId),
      this.payers.termsFor(command.userId),
    ]);
    if (word.isFail) return Result.fail({ code: 'CONTENT_UNAVAILABLE' });
    if (word.value === null) return Result.fail({ code: 'WORD_NOT_FOUND' });
    const entry = spokenEntry(word.value.word, command.word);
    if (entry.kind === 'nothing_to_say') return Result.fail({ code: 'NOTHING_TO_SAY' });
    if (entry.kind === 'not_in_entry') return Result.fail({ code: 'WORD_NOT_IN_ENTRY' });

    const base = { vocabularyItemId: command.vocabularyItemId, text: entry.text };
    if (uploading) return Result.ok({ ...base, status: 'failed', errorCode: NOT_READY, aiCallIds: [] });
    if (terms.isFail) return Result.fail({ code: 'PAYER_UNKNOWN' });

    const asked = await this.ai.sentenceCheck({
      schoolId: terms.value.schoolId,
      userId: command.userId,
      language: word.value.language,
      explanationLanguage: command.explanationLanguage,
      sentence: entry.text,
      recordingAssetId: command.recordingAssetId,
      explain: command.explain,
      // One learner's word: a miss explained once today is not paid for again on the next try.
      ...(command.explain ? { explainMemoryId: uuidv5(`${command.userId}:${command.vocabularyItemId}`, MEMORY_NAMESPACE) } : {}),
      wordCheck: { perLearnerMonthlyCredits: terms.value.perLearnerMonthlyCredits },
    });
    if (asked.isFail) return Result.ok({ ...base, status: 'failed', errorCode: 'ai_unavailable', aiCallIds: [] });
    return Result.ok({ ...base, ...asked.value });
  }
}
