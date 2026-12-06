import { Inject, Optional } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { MEDIA_ASSETS, type IMediaAssets } from '../../../../../shared/application/ports/media-assets.port.js';
import {
  WORD_REFERENCES,
  type IWordReferences,
} from '../../../../../shared/application/ports/pronunciation-trainer.port.js';
import { linkWordReference, type LinkedWordReference } from '../../../../../shared/application/word-reference-link.js';
import { Result } from '../../../../../shared/kernel/result.js';
import { isPassageWord } from '../../../domain/trainer-words.js';
import { TrainerAccess, type TrainerAccessError } from '../../trainer-access.js';
import { GetTrainerReferenceQuery } from './get-trainer-reference.query.js';

export type GetTrainerReferenceError =
  | TrainerAccessError
  /** The prompt is not the exercise's, or the word is not one of its passage. */
  | { code: 'WORD_NOT_IN_PASSAGE' }
  /** media-service (or the synthesis behind it) did not answer: nothing is known about the word. */
  | { code: 'REFERENCE_UNAVAILABLE' };

/** The reference as the trainer's screen plays it — the same as the pronunciation session's. */
export type TrainerReference = LinkedWordReference;

/**
 * The reference of one passage word (plan 95, step 4): media-service's word reference — made on
 * the first ask for every learner, by the platform — with a playable link signed now. Only a
 * word of the attempt's own passage is asked for: the platform pays the synthesis.
 */
@QueryHandler(GetTrainerReferenceQuery)
export class GetTrainerReferenceHandler implements IQueryHandler<GetTrainerReferenceQuery> {
  constructor(
    private readonly access: TrainerAccess,
    @Inject(WORD_REFERENCES) private readonly references: IWordReferences,
    @Optional() @Inject(MEDIA_ASSETS) private readonly media: IMediaAssets | null = null,
  ) {}

  async execute(query: GetTrainerReferenceQuery): Promise<Result<TrainerReference, GetTrainerReferenceError>> {
    const subject = await this.access.subject(query.attemptId, query.userId);
    if (subject.isFail) return Result.fail(subject.error);
    const prompt = subject.value.prompts.find((p) => p.id === query.itemId);
    if (!prompt || !isPassageWord(query.word, prompt.text)) return Result.fail({ code: 'WORD_NOT_IN_PASSAGE' });
    const word = query.word.trim().toLowerCase();

    const linked = await linkWordReference(this.references, this.media, subject.value.attempt.targetLanguage, word);
    return linked.isOk ? Result.ok(linked.value) : Result.fail({ code: 'REFERENCE_UNAVAILABLE' });
  }
}
