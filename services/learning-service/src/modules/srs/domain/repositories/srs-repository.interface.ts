import type { ReviewCard, SrsContentType } from '../entities/review-card.entity.js';
import type { SrsTrack } from '../value-objects/srs-track.js';

export interface SrsStats {
  newCount: number;
  learningCount: number;
  reviewCount: number;
  relearningCount: number;
  suspendedCount: number;
  dueNowCount: number;
  /**
   * Of `dueNowCount`, the word cards (`VOCABULARY_WORD`); the rest are exercise and gap cards.
   * The clients' «N words» beside the due number reads it — counted from the words on the phone
   * it disagreed with the server's total (platform plan 91, 1.8-179).
   */
  dueNowWordCount: number;
  reviewedTodayCount: number;
}

export const SRS_REPOSITORY = Symbol('ISrsRepository');

export interface ISrsRepository {
  findById(id: string): Promise<ReviewCard | null>;
  findByUserAndContent(
    userId: string,
    contentType: SrsContentType,
    contentId: string,
  ): Promise<ReviewCard | null>;
  // Batch lookup for mastery roll-ups (plan 21 §2.1/§2.2) — avoids N+1 queries
  // when aggregating over dozens of atoms reachable through ContentRelation.
  findByUserAndContents(
    userId: string,
    contentType: SrsContentType,
    contentIds: string[],
  ): Promise<ReviewCard[]>;
  /** The learner's `EXERCISE_GAP` cards inside these exercises. */
  findGapCardsOfExercises(userId: string, exerciseIds: string[]): Promise<ReviewCard[]>;
  /**
   * Every card of one content type the user has, due or not, suspended included — the copy
   * a client keeps to schedule offline (VoxOrd offline plan, B1). Never shadow cards.
   */
  findByUserAndType(userId: string, contentType: SrsContentType): Promise<ReviewCard[]>;
  /**
   * Every card of one content type, suspended and shadow types included. For
   * service-to-service readers that decide what to schedule (plan 85), never for a
   * screen: a shadow card is still invisible to the learner.
   */
  findAllByUserAndTypeIncludingShadow(userId: string, contentType: SrsContentType): Promise<ReviewCard[]>;
  /** Due cards, narrowed to one memory when the caller names a track (plan 63 phase 6). */
  findDueCards(
    userId: string,
    limit: number,
    now: Date,
    track?: SrsTrack,
  ): Promise<ReviewCard[]>;
  save(card: ReviewCard): Promise<void>;
  /**
   * Writes a due date `ReviewCard.pullDueTo` moved, and nothing else — only if the stored one is
   * still later and the card is not suspended. A flag arrives beside the hand-in that rates the
   * same card: a whole-card `save` of a copy read before that rating would undo it.
   */
  savePulledDue(card: ReviewCard): Promise<void>;
  countNewToday(userId: string, since: Date): Promise<number>;
  countReviewedToday(userId: string, since: Date): Promise<number>;
  getStatsByUser(userId: string, now: Date): Promise<SrsStats>;
  // Returns the count of consecutive days (ending today) on which the user
  // reviewed at least one card. Uses lastReviewedAt to walk backwards.
  getStreakDays(userId: string, now: Date): Promise<number>;
  /**
   * Deletes every learner's `EXERCISE_GAP` card on this exercise whose piece is not among
   * `keepKeys` — the piece was deleted and nothing will rate it again (plan 68). Returns the
   * learners who lost a card.
   */
  deleteGapCardsExcept(exerciseId: string, keepKeys: readonly string[]): Promise<string[]>;
}
