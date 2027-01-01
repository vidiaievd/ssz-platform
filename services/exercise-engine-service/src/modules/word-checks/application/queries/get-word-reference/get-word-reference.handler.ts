import { Inject, Optional } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { wordsOf } from '@ssz/shared-kernel/text';
import { MEDIA_ASSETS, type IMediaAssets } from '../../../../../shared/application/ports/media-assets.port.js';
import { WORD_REFERENCES, type IWordReferences } from '../../../../../shared/application/ports/pronunciation-trainer.port.js';
import { linkWordReference, type LinkedWordReference } from '../../../../../shared/application/word-reference-link.js';
import { Result } from '../../../../../shared/kernel/result.js';
import { isNumberToken } from '../../../../pronunciation-trainer/domain/trainer-words.js';
import { spokenEntry } from '../../../domain/spoken-entry.js';
import { READABLE_WORDS, type IReadableWords } from '../../ports/word-check.ports.js';
import { GetWordReferenceQuery } from './get-word-reference.query.js';

export type GetWordReferenceError =
  | { code: 'WORD_NOT_FOUND' }
  | { code: 'WORD_NOT_IN_ENTRY' }
  | { code: 'NOTHING_TO_SAY' }
  | { code: 'CONTENT_UNAVAILABLE' }
  /** media-service (or the synthesis behind it) did not answer: nothing is known about the word. */
  | { code: 'REFERENCE_UNAVAILABLE' };

/**
 * The reference of a dictionary word, for the trainer opened from its card (plan 106, К3): the
 * reading trainer's — one word, made once for everyone and paid by the platform. Only a word of an
 * entry this learner may read is asked for. A whole expression has none (Р10: the trainer takes
 * its words one by one), nor has a number: `none`, and nothing is synthesized.
 */
@QueryHandler(GetWordReferenceQuery)
export class GetWordReferenceHandler implements IQueryHandler<GetWordReferenceQuery> {
  constructor(
    @Inject(READABLE_WORDS) private readonly words: IReadableWords,
    @Inject(WORD_REFERENCES) private readonly references: IWordReferences,
    @Optional() @Inject(MEDIA_ASSETS) private readonly media: IMediaAssets | null = null,
  ) {}

  async execute(query: GetWordReferenceQuery): Promise<Result<LinkedWordReference, GetWordReferenceError>> {
    const word = await this.words.read(query.vocabularyItemId, query.userId);
    if (word.isFail) return Result.fail({ code: 'CONTENT_UNAVAILABLE' });
    if (word.value === null) return Result.fail({ code: 'WORD_NOT_FOUND' });
    const entry = spokenEntry(word.value.word, query.word);
    if (entry.kind === 'nothing_to_say') return Result.fail({ code: 'NOTHING_TO_SAY' });
    if (entry.kind === 'not_in_entry') return Result.fail({ code: 'WORD_NOT_IN_ENTRY' });

    const said = wordsOf(entry.text);
    if (said.length !== 1 || isNumberToken(said[0]!)) {
      return Result.ok({ status: 'none', word: entry.text, reason: 'not_a_word', tone: null });
    }
    const linked = await linkWordReference(this.references, this.media, word.value.language, said[0]!);
    return linked.isOk ? Result.ok(linked.value) : Result.fail({ code: 'REFERENCE_UNAVAILABLE' });
  }
}
