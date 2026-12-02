import { jest } from '@jest/globals';
import { GetDueCardsHandler } from '../../../../../src/modules/srs/application/queries/get-due-cards.handler.js';
import { GetDueCardsQuery } from '../../../../../src/modules/srs/application/queries/get-due-cards.query.js';
import { ReviewCard } from '../../../../../src/modules/srs/domain/entities/review-card.entity.js';
import type { ISrsRepository } from '../../../../../src/modules/srs/domain/repositories/srs-repository.interface.js';
import type { ISrsScheduler } from '../../../../../src/modules/srs/application/ports/srs-scheduler.port.js';
import type { ISrsLimitsPolicy } from '../../../../../src/modules/srs/application/ports/srs-limits-policy.port.js';
import type { IClock } from '../../../../../src/shared/application/ports/clock.port.js';
import type { IContentClient } from '../../../../../src/shared/application/ports/content-client.port.js';
import { ContentClientError } from '../../../../../src/shared/application/ports/content-client.port.js';
import { Result } from '../../../../../src/shared/kernel/result.js';

const NOW        = new Date('2026-04-29T10:00:00Z');
const USER_ID    = 'c3254eb9-3fb3-4559-9dbf-2cea12f40ed5';
const CONTENT_ID = 'eb1aa566-c4e0-4ffa-8018-e9ce2abc5d08';
const REVIEWED_TODAY = 4;
const DAILY_LIMIT = 100;
const STREAK_DAYS = 7;

function makeCards(n: number): ReviewCard[] {
  return Array.from({ length: n }, () => ReviewCard.create(USER_ID, 'EXERCISE', CONTENT_ID, 'lexis', NOW));
}

function makeVocabCard(itemId: string): ReviewCard {
  return ReviewCard.create(USER_ID, 'VOCABULARY_WORD', itemId, 'lexis', NOW);
}

function makeDisplayItem(itemId: string, word: string) {
  return {
    itemId,
    listId: 'list-1',
    word,
    partOfSpeech: 'noun',
    ipaTranscription: null,
    pronunciationAudioMediaId: null,
    translation: {
      language: 'ru',
      primaryTranslation: `${word}-ru`,
      alternativeTranslations: [],
      definition: null,
      usageNotes: null,
      fallbackUsed: false,
    },
    immersionMode: false,
    examples: [],
  };
}

function makeHandler(overrides: {
  dbCards?: ReviewCard[];
  contentClient?: Partial<IContentClient>;
} = {}) {
  const dbCards = overrides.dbCards ?? [];

  const repo: ISrsRepository = {
    findById: jest.fn(),
    findByUserAndContent: jest.fn(),
    findDueCards: jest.fn<() => Promise<ReviewCard[]>>().mockResolvedValue(dbCards),
    save: jest.fn(),
    countNewToday: jest.fn(),
    countReviewedToday: jest.fn(),
    getStatsByUser: jest.fn(),
    getStreakDays: jest.fn<() => Promise<number>>().mockResolvedValue(STREAK_DAYS),
  } as any;

  const scheduler: ISrsScheduler = {
    schedule: jest.fn(),
    getRetrievability: jest.fn(),
    predictIntervals: jest.fn().mockReturnValue([]),
  } as any;

  const limitsPolicy: ISrsLimitsPolicy = {
    claimNewCardDay: jest.fn(),
    canReview: jest.fn(),
    incrementReviewCount: jest.fn(),
    getReviewedCount: jest.fn<() => Promise<number>>().mockResolvedValue(REVIEWED_TODAY),
    getDailyReviewLimit: jest.fn().mockReturnValue(DAILY_LIMIT),
  } as any;

  const clock: IClock = { now: () => NOW };

  const contentClient = {
    getVocabularyItemsForDisplay: jest
      .fn<() => Promise<Result<unknown[], ContentClientError>>>()
      .mockResolvedValue(Result.ok([])),
    ...overrides.contentClient,
  } as unknown as IContentClient;

  return {
    handler: new GetDueCardsHandler(repo, scheduler, limitsPolicy, clock, contentClient),
    repo,
    contentClient,
  };
}

describe('GetDueCardsHandler', () => {
  it('reads the due cards from the database on every call', async () => {
    const cards = makeCards(3);
    const { handler, repo } = makeHandler({ dbCards: cards });

    const result = await handler.execute(new GetDueCardsQuery(USER_ID, 20));

    expect(result.cards.map((c) => c.id)).toEqual(cards.map((c) => c.id));
    expect(result.reviewedToday).toBe(REVIEWED_TODAY);
    expect(result.dailyLimit).toBe(DAILY_LIMIT);
    expect(result.streakDays).toBe(STREAK_DAYS);
    expect(repo.findDueCards).toHaveBeenCalledWith(USER_ID, 20, NOW, undefined);
    expect(repo.findById).not.toHaveBeenCalled();
  });

  // Plan 91, finding 1.8-32: a card on a learning step comes due minutes after the queue was
  // first read. The cached set filled at that first read never learnt of it for an hour.
  it('answers a card that came due after an earlier read', async () => {
    const [first, later] = makeCards(2);
    const { handler, repo } = makeHandler({ dbCards: [first] });

    expect((await handler.execute(new GetDueCardsQuery(USER_ID, 20))).cards).toHaveLength(1);

    (repo.findDueCards as jest.Mock<() => Promise<ReviewCard[]>>).mockResolvedValue([first, later]);
    const result = await handler.execute(new GetDueCardsQuery(USER_ID, 20));

    expect(result.cards.map((c) => c.id)).toEqual([first.id, later.id]);
  });

  it('answers an empty queue when nothing is due', async () => {
    const { handler } = makeHandler({ dbCards: [] });

    const result = await handler.execute(new GetDueCardsQuery(USER_ID, 20));

    expect(result.cards).toHaveLength(0);
  });

  it('resolves word content for VOCABULARY_WORD cards and leaves EXERCISE cards bare', async () => {
    const vocab = makeVocabCard('11111111-1111-4111-8111-111111111111');
    const exercise = makeCards(1)[0];
    const { handler, contentClient } = makeHandler({
      dbCards: [vocab, exercise],
      contentClient: {
        getVocabularyItemsForDisplay: jest
          .fn<any>()
          .mockResolvedValue(Result.ok([makeDisplayItem(vocab.contentId, 'hus')])),
      },
    });

    const result = await handler.execute(new GetDueCardsQuery(USER_ID, 20, 'ru'));

    expect(contentClient.getVocabularyItemsForDisplay).toHaveBeenCalledWith(
      [vocab.contentId],
      'ru',
      { includeExamples: false },
    );
    const vocabDto = result.cards.find((c) => c.contentType === 'VOCABULARY_WORD')!;
    expect(vocabDto.front?.word).toBe('hus');
    expect(vocabDto.back?.translation).toBe('hus-ru');
    const exerciseDto = result.cards.find((c) => c.contentType === 'EXERCISE')!;
    expect(exerciseDto.front ?? null).toBeNull();
  });

  it('never calls Content Service when no vocabulary cards are due', async () => {
    const { handler, contentClient } = makeHandler({ dbCards: makeCards(2) });

    await handler.execute(new GetDueCardsQuery(USER_ID, 20));

    expect(contentClient.getVocabularyItemsForDisplay).not.toHaveBeenCalled();
  });

  it('still returns the queue when the content lookup fails', async () => {
    const vocab = makeVocabCard('22222222-2222-4222-8222-222222222222');
    const { handler } = makeHandler({
      dbCards: [vocab],
      contentClient: {
        getVocabularyItemsForDisplay: jest
          .fn<any>()
          .mockResolvedValue(Result.fail(new ContentClientError('boom', 500))),
      },
    });

    const result = await handler.execute(new GetDueCardsQuery(USER_ID, 20));

    expect(result.cards).toHaveLength(1);
    expect(result.cards[0].front ?? null).toBeNull();
  });

  // Plan 63 phase 6 — one memory rather than the day's whole queue.
  describe('track filter', () => {
    it('carries the track into the repository and the budget numbers', async () => {
      const cards = makeCards(1);
      const { handler, repo } = makeHandler({ dbCards: cards });

      const result = await handler.execute(
        new GetDueCardsQuery(USER_ID, 20, 'en', false, 'grammar'),
      );

      expect(repo.findDueCards).toHaveBeenCalledWith(USER_ID, 20, NOW, 'grammar');
      expect(result.track).toBe('grammar');
    });

    it('reports the day as a whole when nobody named a track', async () => {
      const { handler, repo } = makeHandler({ dbCards: makeCards(1) });

      const result = await handler.execute(new GetDueCardsQuery(USER_ID, 20));

      expect(repo.findDueCards).toHaveBeenCalledWith(USER_ID, 20, NOW, undefined);
      expect(result.track).toBeNull();
    });
  });
});
