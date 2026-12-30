import { Inject } from '@nestjs/common';
import { QueryBus, QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import {
  CONTENT_CLIENT,
  type IContentClient,
} from '../../../../shared/application/ports/content-client.port.js';
import { GetLearnerSoundAtomsQuery } from '../../../srs/application/queries/get-learner-sound-atoms.query.js';
import type { LearnerSoundAtomsResult } from '../../../srs/application/queries/get-learner-sound-atoms.handler.js';
import { ruleState, wordState } from '../../domain/knowledge-state.js';
import { isCefrLevel, PROFILE_SETTINGS } from '../../domain/profile-settings.js';
import {
  countByLevel,
  estimateLevel,
  noLevel,
  type LevelEstimate,
} from '../../domain/skill-level.js';
import type { GrammarProfile, LearnerProfile } from '../learner-profile.js';
import {
  LEARNER_CARD_READER,
  type ILearnerCardReader,
  type LearnerCard,
} from '../ports/learner-card-reader.port.js';
import { GetLearnerProfileQuery } from './get-learner-profile.query.js';

/** One section of the profile: what was counted, the level it gives, the cards behind it. */
interface Section<T> {
  data: T | null;
  estimate: LevelEstimate;
  answered: LearnerCard[];
}

const without = (reason: 'not_built' | 'unavailable'): Section<never> => ({
  data: null,
  estimate: noLevel(reason),
  answered: [],
});

/**
 * The learner profile (plan 105, У1). A section that cannot be read is null and says why in
 * `estimate`; the others answer all the same.
 */
@QueryHandler(GetLearnerProfileQuery)
export class GetLearnerProfileHandler implements IQueryHandler<GetLearnerProfileQuery, LearnerProfile> {
  constructor(
    @Inject(LEARNER_CARD_READER) private readonly cards: ILearnerCardReader,
    @Inject(CONTENT_CLIENT) private readonly content: IContentClient,
    private readonly queryBus: QueryBus,
  ) {}

  async execute({ userId, language }: GetLearnerProfileQuery): Promise<LearnerProfile> {
    const [cards, sounds] = await Promise.all([
      this.cards.cardsOf(userId),
      this.queryBus.execute<GetLearnerSoundAtomsQuery, LearnerSoundAtomsResult>(
        new GetLearnerSoundAtomsQuery(userId, language),
      ),
    ]);
    const [grammar, vocabulary] = await Promise.all([
      this.grammar(cards.rules, language),
      this.vocabulary(cards.words, language),
    ]);

    return {
      userId,
      language,
      grammar: grammar.data,
      vocabulary: vocabulary.data,
      speech: null,
      sounds: { weak: weakSounds(sounds) },
      estimate: {
        grammar: grammar.estimate,
        vocabulary: vocabulary.estimate,
        speech: noLevel('not_built'),
        reading: noLevel('not_built'),
        listening: noLevel('not_built'),
      },
      sources: { test: null, works: lastAnswer([...grammar.answered, ...vocabulary.answered]) },
    };
  }

  /** Rules of the platform's catalogue only: a course's own atom has no level. */
  private async grammar(cards: LearnerCard[], language: string): Promise<Section<GrammarProfile>> {
    const catalog = await this.content.getGrammarCatalogAtoms(language);
    if (catalog.isFail) return without('unavailable');
    if (catalog.value.length === 0) return without('not_built');

    const cardOf = new Map(cards.map((card) => [card.contentId, card]));
    const rules = catalog.value.flatMap(({ atomId, level }) => {
      if (!isCefrLevel(level)) return [];
      const card = cardOf.get(atomId) ?? null;
      return [{ atomId, level, card, state: ruleState(card) }];
    });

    const levels = countByLevel(rules).map((counts) => ({
      ...counts,
      total: rules.filter((rule) => rule.level === counts.level).length,
    }));
    return {
      data: {
        levels,
        atoms: rules.flatMap(({ atomId, level, state }) =>
          state === 'no_data' ? [] : [{ atomId, level, state }],
        ),
      },
      estimate: estimateLevel(levels),
      answered: rules.flatMap((rule) => rule.card ?? []),
    };
  }

  private async vocabulary(
    cards: LearnerCard[],
    language: string,
  ): Promise<Section<NonNullable<LearnerProfile['vocabulary']>>> {
    const levelsOfWords = await this.content.getWordLevels(cards.map((card) => card.contentId));
    if (levelsOfWords.isFail) return without('unavailable');

    const cardOf = new Map(cards.map((card) => [card.contentId, card]));
    const words = levelsOfWords.value.flatMap((word) => {
      const card = cardOf.get(word.itemId);
      if (!card || word.language !== language || !isCefrLevel(word.level)) return [];
      return [{ level: word.level, card, state: wordState(card) }];
    });

    const levels = countByLevel(words);
    return {
      data: { levels },
      estimate: estimateLevel(levels),
      answered: words.map((word) => word.card),
    };
  }
}

/** Named weak by a check in the last fortnight, or missed when last asked about. */
function weakSounds({ cards, flags }: LearnerSoundAtomsResult): string[] {
  const missed = cards.filter(
    (card) =>
      card.state === 'RELEARNING' ||
      (card.lastReviewedAt !== null && card.stability < PROFILE_SETTINGS.weakSoundStabilityDays),
  );
  return [...new Set([...flags.map((flag) => flag.atomId), ...missed.map((card) => card.atomId)])];
}

function lastAnswer(cards: LearnerCard[]): { lastAnsweredAt: string } | null {
  const times = cards.flatMap((card) => card.lastReviewedAt?.getTime() ?? []);
  if (times.length === 0) return null;
  return { lastAnsweredAt: new Date(times.reduce((a, b) => Math.max(a, b))).toISOString() };
}
