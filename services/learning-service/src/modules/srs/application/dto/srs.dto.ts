import type { SrsTrack } from '../../domain/value-objects/srs-track.js';
import type { ReviewCard } from '../../domain/entities/review-card.entity.js';
import type { SrsStats } from '../../domain/repositories/srs-repository.interface.js';
import type { PredictedInterval } from '../ports/srs-scheduler.port.js';
import type { VocabularyItemDisplayRef } from '../../../../shared/application/ports/content-client.port.js';

/**
 * Renderable content for a VOCABULARY_WORD card, resolved from Content Service.
 * A card itself carries only `contentId`, and no client can turn that into a
 * word on its own (the public item route is nested under a list id the card
 * does not know), so the composition happens here — once, for every client.
 * Null on EXERCISE cards and whenever the lookup fails; never blocks the queue.
 */
export interface ReviewCardFrontDto {
  word: string;
  partOfSpeech: string | null;
  ipaTranscription: string | null;
  audioMediaId: string | null;
  listId: string;
}

export interface ReviewCardBackDto {
  translation: string | null;
  alternativeTranslations: string[];
  definition: string | null;
  usageNotes: string | null;
  translationLanguage: string | null;
  /** True when the translation came from a fallback language. */
  fallbackUsed: boolean;
  /** True when no usable translation exists — show the target language only. */
  immersionMode: boolean;
  examples: Array<{ text: string; translation: string | null; audioMediaId: string | null }>;
}

export interface ReviewCardDto {
  id: string;
  userId: string;
  contentType: string;
  contentId: string;
  state: string;
  dueAt: string;
  stability: number;
  difficulty: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  lastReviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  predicted: PredictedInterval[];
  front?: ReviewCardFrontDto | null;
  back?: ReviewCardBackDto | null;
}

export function toVocabularyCardContent(item: VocabularyItemDisplayRef): {
  front: ReviewCardFrontDto;
  back: ReviewCardBackDto;
} {
  return {
    front: {
      word: item.word,
      partOfSpeech: item.partOfSpeech,
      ipaTranscription: item.ipaTranscription,
      audioMediaId: item.pronunciationAudioMediaId,
      listId: item.listId,
    },
    back: {
      translation: item.translation?.primaryTranslation ?? null,
      alternativeTranslations: item.translation?.alternativeTranslations ?? [],
      definition: item.translation?.definition ?? null,
      usageNotes: item.translation?.usageNotes ?? null,
      translationLanguage: item.translation?.language ?? null,
      fallbackUsed: item.translation?.fallbackUsed ?? false,
      immersionMode: item.immersionMode,
      examples: item.examples.map((ex) => ({
        text: ex.exampleText,
        translation: ex.translation?.translatedText ?? null,
        audioMediaId: ex.audioMediaId,
      })),
    },
  };
}

export interface SrsStatsDto {
  newCount: number;
  learningCount: number;
  reviewCount: number;
  relearningCount: number;
  suspendedCount: number;
  dueNowCount: number;
  dueNowWordCount: number;
  reviewedTodayCount: number;
}

export function toReviewCardDto(card: ReviewCard, predicted: PredictedInterval[] = []): ReviewCardDto {
  return {
    id: card.id,
    userId: card.userId,
    contentType: card.contentType,
    contentId: card.contentId,
    state: card.state,
    dueAt: card.dueAt.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduledDays: card.scheduledDays,
    reps: card.reps,
    lapses: card.lapses,
    lastReviewedAt: card.lastReviewedAt?.toISOString() ?? null,
    createdAt: card.createdAt.toISOString(),
    updatedAt: card.updatedAt.toISOString(),
    predicted,
  };
}

export function toSrsStatsDto(stats: SrsStats): SrsStatsDto {
  return { ...stats };
}

/**
 * Minimal projection of a card, enough for the reader to decide how loudly to
 * gloss a word. Deliberately not the full ReviewCardDto: no scheduler call, no
 * content resolution — this endpoint answers for hundreds of ids at a time.
 */
export interface SrsCardStateDto {
  contentId: string;
  state: string;
  stability: number;
  dueAt: string;
}

export interface CardStatesEnvelope {
  states: SrsCardStateDto[];
}

export function toSrsCardStateDto(card: ReviewCard): SrsCardStateDto {
  return {
    contentId: card.contentId,
    state: card.state,
    stability: card.stability,
    dueAt: card.dueAt.toISOString(),
  };
}

/**
 * A card as the client's scheduler needs it: the review DTO plus the two FSRS fields the
 * scheduler reads that the review DTO leaves out. Without `learningSteps` a card in its
 * learning steps would be rescheduled differently on the phone than here.
 */
export interface ReplicaCardDto extends ReviewCardDto {
  elapsedDays: number;
  learningSteps: number;
}

export function toReplicaCardDto(card: ReviewCard): ReplicaCardDto {
  return {
    ...toReviewCardDto(card),
    elapsedDays: card.elapsedDays,
    learningSteps: card.learningSteps,
  };
}

export interface VocabularyReplicaEnvelope {
  /** When the copy was taken — the client measures its own clock against it. */
  serverTime: string;
  /** Vocabulary reviews counted today, and the cap they are measured against. */
  reviewedToday: number;
  dailyLimit: number;
  /** Every vocabulary card, suspended included; `predicted` is always empty. */
  cards: ReplicaCardDto[];
}

export interface DueCardsEnvelope {
  cards: ReviewCardDto[];
  /**
   * Reviews done today and the cap they are counted against, both for the track the
   * caller asked about — or summed across the tracks when it asked for the day as a
   * whole (plan 63 phase 6), so that the pair is always about the same thing.
   */
  reviewedToday: number;
  dailyLimit: number;
  /** Which memory the two numbers above are about; null when they are about both. */
  track: SrsTrack | null;
  streakDays: number;
}
