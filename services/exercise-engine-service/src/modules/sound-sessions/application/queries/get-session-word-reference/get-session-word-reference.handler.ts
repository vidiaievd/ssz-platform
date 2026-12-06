import { Inject, Optional } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { MEDIA_ASSETS, type IMediaAssets } from '../../../../../shared/application/ports/media-assets.port.js';
import {
  WORD_REFERENCES,
  type IWordReferences,
} from '../../../../../shared/application/ports/pronunciation-trainer.port.js';
import { linkWordReference, type LinkedWordReference } from '../../../../../shared/application/word-reference-link.js';
import { Result } from '../../../../../shared/kernel/result.js';
import { sessionWords } from '../../../domain/session-plan.js';
import { SoundSessionLoader, type LoadSessionError } from '../../session-loader.js';
import { GetSessionWordReferenceQuery } from './get-session-word-reference.query.js';

export type GetSessionWordReferenceError =
  | LoadSessionError
  /** The word is not one the session says. */
  | { code: 'WORD_NOT_IN_SESSION' }
  /** media-service (or the synthesis behind it) did not answer: nothing is known about the word. */
  | { code: 'REFERENCE_UNAVAILABLE' };

/**
 * The word alone, beside the step's carrier frame (plan 91, П-23, OQ-143 (б)): the same reference
 * as the reading trainer's (plan 95) — the language's voice, its toneme checked, made once for
 * everyone and paid by the platform. Only a word of the learner's own session is asked for. Read
 * in any state of the session: the learner looks back at a step after its verdict (П-24).
 */
@QueryHandler(GetSessionWordReferenceQuery)
export class GetSessionWordReferenceHandler implements IQueryHandler<GetSessionWordReferenceQuery> {
  constructor(
    private readonly sessions: SoundSessionLoader,
    @Inject(WORD_REFERENCES) private readonly references: IWordReferences,
    @Optional() @Inject(MEDIA_ASSETS) private readonly media: IMediaAssets | null = null,
  ) {}

  async execute(
    query: GetSessionWordReferenceQuery,
  ): Promise<Result<LinkedWordReference, GetSessionWordReferenceError>> {
    const loaded = await this.sessions.load(query.attemptId, query.userId);
    if (loaded.isFail) return Result.fail(loaded.error);
    const { plan } = loaded.value;

    const word = query.word.trim().toLowerCase();
    if (!sessionWords(plan).has(word)) return Result.fail({ code: 'WORD_NOT_IN_SESSION' });

    const linked = await linkWordReference(this.references, this.media, plan.language, word);
    return linked.isOk ? Result.ok(linked.value) : Result.fail({ code: 'REFERENCE_UNAVAILABLE' });
  }
}
