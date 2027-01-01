import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root.base.js';
import { Result } from '../../../../shared/kernel/result.js';
import { ReviewRating } from '../value-objects/review-rating.vo.js';
import { CardSuspendedError, type SrsDomainError } from '../exceptions/srs.errors.js';
import { ReviewCardCreatedEvent } from '../events/review-card-created.event.js';
import { ReviewCardReviewedEvent } from '../events/review-card-reviewed.event.js';
import { ReviewCardSuspendedEvent } from '../events/review-card-suspended.event.js';
import type { SrsTrack } from '../value-objects/srs-track.js';

/**
 * `EXERCISE_GAP` points at one gap inside an exercise, with `contentId` shaped
 * `<exerciseId>#<gapKey>` (plan 36 §C.1). Its own type rather than a composite id
 * under `EXERCISE`, so that code taking an `EXERCISE` card's `contentId` for an
 * exercise UUID keeps being right.
 */
export type SrsContentType = 'EXERCISE' | 'EXERCISE_GAP' | 'VOCABULARY_WORD' | 'GRAMMAR_ATOM' | 'SOUND_ATOM';

/**
 * Card types written in shadow (plan 63 phase 5).
 *
 * The fan-out rates a grammar atom's card from the same attempts as the cards the
 * learner already has, and the point of the phase is that the two models run side by
 * side long enough to be compared. That only holds if the new one changes nothing the
 * learner can see: these cards are kept out of the due queue, out of the streak, and
 * out of every count the queue reports about itself. Nothing renders a grammar atom
 * yet either, so a card of this type reaching `GET /srs/due` would be an item the
 * client cannot draw.
 *
 * The list is read wherever a query answers a learner rather than an analyst — see
 * `PrismaSrsRepository`. It empties in phase 7, when the comparison is settled and the
 * old types are the ones suspended.
 */
export const SHADOW_CONTENT_TYPES: readonly SrsContentType[] = ['GRAMMAR_ATOM', 'SOUND_ATOM'];

/**
 * The card type of an atom the engine names (`atomType` of its targets and flags), for the
 * atoms that have a card of their own beside the exercise's: grammar atoms (plan 63 phase 5)
 * and sound families (plan 86, step 8.3). Words keep their own fan-out.
 */
export const ATOM_CARD_TYPES: Readonly<Record<string, SrsContentType>> = {
  grammar_rule_atom: 'GRAMMAR_ATOM',
  sound: 'SOUND_ATOM',
};

// Mirrors FSRS State enum (New=0, Learning=1, Review=2, Relearning=3) plus our own Suspended.
export type ReviewCardState = 'NEW' | 'LEARNING' | 'REVIEW' | 'RELEARNING' | 'SUSPENDED';

// Skip-known seed paths (plan 21 §2.3): both create the card directly in REVIEW
// instead of NEW, so it never enters the new-learner introduction queue.
// DIAGNOSTIC_KNOWN (placement test confirmed it) gets a far-out due date;
// CLAIMED_KNOWN (self-declared, unverified) gets a near one so FSRS re-confirms sooner.
export type SrsSeedKind = 'DIAGNOSTIC_KNOWN' | 'CLAIMED_KNOWN';

const SEED_STABILITY_DAYS: Record<SrsSeedKind, number> = {
  DIAGNOSTIC_KNOWN: 60,
  CLAIMED_KNOWN: 14,
};

// FSRS difficulty is on a 1-10 scale; 5 is the library's neutral default for a
// card with no review history.
const SEED_DIFFICULTY = 5;

/** How an answer given with nothing to choose from went — see `ReviewCard.noteRecall`. */
export type RecallOutcome = 'right' | 'wrong';

export function laterOf(a: Date | null, b: Date | null): Date | null {
  if (!a || !b) return a ?? b;
  return b.getTime() > a.getTime() ? b : a;
}

export interface SchedulingResult {
  state: ReviewCardState;
  dueAt: Date;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  // ts-fsrs v5 internal: current position in the learning/relearning steps array.
  learningSteps: number;
}

export interface ReviewCardPersistenceProps {
  id: string;
  userId: string;
  contentType: SrsContentType;
  contentId: string;
  track: SrsTrack;
  state: ReviewCardState;
  dueAt: Date;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  learningSteps: number;
  lastReviewedAt: Date | null;
  /** See `ReviewCard.noteRecall`. */
  lastRecalledAt: Date | null;
  lastRecallMissedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class ReviewCard extends AggregateRoot {
  private constructor(
    id: string,
    private _userId: string,
    private _contentType: SrsContentType,
    private _contentId: string,
    private readonly _track: SrsTrack,
    private _state: ReviewCardState,
    private _dueAt: Date,
    private _stability: number,
    private _difficulty: number,
    private _elapsedDays: number,
    private _scheduledDays: number,
    private _reps: number,
    private _lapses: number,
    private _learningSteps: number,
    private _lastReviewedAt: Date | null,
    private _lastRecalledAt: Date | null,
    private _lastRecallMissedAt: Date | null,
    private readonly _createdAt: Date,
    private _updatedAt: Date,
  ) {
    super(id);
  }

  static create(
    userId: string,
    contentType: SrsContentType,
    contentId: string,
    track: SrsTrack,
    now: Date,
    // When the first review happens. Introduction by default; a later day when the
    // day's new-card budget is spent (plan 37 §C.1).
    dueAt: Date = now,
  ): ReviewCard {
    const card = new ReviewCard(
      randomUUID(),
      userId,
      contentType,
      contentId,
      track,
      'NEW',
      dueAt,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      null,
      null,
      null,
      now,
      now,
    );
    card.addDomainEvent(new ReviewCardCreatedEvent(card.id, {
      userId,
      contentType,
      contentId,
      track,
      dueAt: dueAt.toISOString(),
    }));
    return card;
  }

  static createSeeded(
    userId: string,
    contentType: SrsContentType,
    contentId: string,
    track: SrsTrack,
    seedKind: SrsSeedKind,
    now: Date,
  ): ReviewCard {
    const stability = SEED_STABILITY_DAYS[seedKind];
    const dueAt = new Date(now.getTime() + stability * 24 * 60 * 60 * 1000);

    const card = new ReviewCard(
      randomUUID(),
      userId,
      contentType,
      contentId,
      track,
      'REVIEW',
      dueAt,
      stability,
      SEED_DIFFICULTY,
      0,
      stability,
      0,
      0,
      0,
      // The seed acts as a pseudo-review: it asserts the memory exists right now,
      // so the forgetting curve starts here. Leaving this null would put the card
      // in REVIEW with no reference point, and FSRS cannot measure elapsed time
      // from nothing (ts-fsrs >= 5.4.0 throws on it).
      now,
      null,
      null,
      now,
      now,
    );
    card.addDomainEvent(new ReviewCardCreatedEvent(card.id, {
      userId,
      contentType,
      contentId,
      track,
      dueAt: dueAt.toISOString(),
      seedKind,
    }));
    return card;
  }

  static reconstitute(props: ReviewCardPersistenceProps): ReviewCard {
    return new ReviewCard(
      props.id,
      props.userId,
      props.contentType,
      props.contentId,
      props.track,
      props.state,
      props.dueAt,
      props.stability,
      props.difficulty,
      props.elapsedDays,
      props.scheduledDays,
      props.reps,
      props.lapses,
      props.learningSteps,
      props.lastReviewedAt,
      props.lastRecalledAt,
      props.lastRecallMissedAt,
      props.createdAt,
      props.updatedAt,
    );
  }

  review(
    rating: ReviewRating,
    result: SchedulingResult,
    reviewedAt: Date,
  ): Result<void, SrsDomainError> {
    if (this._state === 'SUSPENDED') {
      return Result.fail(new CardSuspendedError());
    }

    const previousState = this._state;
    // A new card the day's budget pushed to a later day (plan 37 §C.1) is still rated by
    // the attempt that introduced it, there and then — that is real evidence. But its
    // first return stays on the day the budget gave it: a fresh card's learning step is
    // minutes, and letting the rating pull it back to today would spend the very budget
    // that was already spent. A longer interval from the rating wins as usual.
    const heldUntil =
      previousState === 'NEW' && this._dueAt.getTime() > reviewedAt.getTime()
        ? this._dueAt
        : null;

    this._state = result.state;
    this._dueAt =
      heldUntil && heldUntil.getTime() > result.dueAt.getTime() ? heldUntil : result.dueAt;
    this._stability = result.stability;
    this._difficulty = result.difficulty;
    this._elapsedDays = result.elapsedDays;
    this._scheduledDays = result.scheduledDays;
    this._learningSteps = result.learningSteps;
    this._reps += 1;

    // A lapse is a REVIEW-state card rated AGAIN (falling back to relearning).
    if (previousState === 'REVIEW' && rating.value === 'AGAIN') {
      this._lapses += 1;
    }

    this._lastReviewedAt = reviewedAt;
    this._updatedAt = reviewedAt;

    this.addDomainEvent(new ReviewCardReviewedEvent(this.id, {
      userId: this._userId,
      contentType: this._contentType,
      contentId: this._contentId,
      rating: rating.value,
      newState: this._state,
      newDueAt: this._dueAt.toISOString(),
      scheduledDays: this._scheduledDays,
      reviewedAt: reviewedAt.toISOString(),
    }));

    return Result.ok();
  }

  /**
   * The learner answered with nothing to choose from, right or wrong (plan 105, OQ-217, OQ-226).
   * Only the profile reads the two dates — the schedule does not. An older attempt synced late
   * never moves one back.
   */
  noteRecall(outcome: RecallOutcome, at: Date): void {
    if (outcome === 'right') this._lastRecalledAt = laterOf(this._lastRecalledAt, at);
    else this._lastRecallMissedAt = laterOf(this._lastRecallMissedAt, at);
  }

  /**
   * Brings the card due no later than `latest` (plan 85, §1 rule 2): a mistake on the rule was
   * seen, so it comes back sooner. Not a review — no rating, no FSRS state, no reps; the next
   * review decides what the card is worth. A suspended card is the learner's decision and stays
   * as it is. Answers whether anything moved.
   */
  pullDueTo(latest: Date, now: Date): boolean {
    if (this._state === 'SUSPENDED') return false;
    if (this._dueAt.getTime() <= latest.getTime()) return false;
    this._dueAt = latest;
    this._updatedAt = now;
    return true;
  }

  suspend(now: Date): void {
    this._state = 'SUSPENDED';
    this._updatedAt = now;
    this.addDomainEvent(new ReviewCardSuspendedEvent(this.id, {
      userId: this._userId,
      contentType: this._contentType,
      contentId: this._contentId,
      suspended: true,
    }));
  }

  unsuspend(now: Date): void {
    // Restore to REVIEW so the card appears in the due queue immediately.
    this._state = 'REVIEW';
    this._dueAt = now;
    this._updatedAt = now;
    this.addDomainEvent(new ReviewCardSuspendedEvent(this.id, {
      userId: this._userId,
      contentType: this._contentType,
      contentId: this._contentId,
      suspended: false,
    }));
  }

  get userId(): string { return this._userId; }
  get contentType(): SrsContentType { return this._contentType; }
  get contentId(): string { return this._contentId; }
  get track(): SrsTrack { return this._track; }
  get state(): ReviewCardState { return this._state; }
  get dueAt(): Date { return this._dueAt; }
  get stability(): number { return this._stability; }
  get difficulty(): number { return this._difficulty; }
  get elapsedDays(): number { return this._elapsedDays; }
  get scheduledDays(): number { return this._scheduledDays; }
  get reps(): number { return this._reps; }
  get lapses(): number { return this._lapses; }
  get learningSteps(): number { return this._learningSteps; }
  get lastReviewedAt(): Date | null { return this._lastReviewedAt; }
  get lastRecalledAt(): Date | null { return this._lastRecalledAt; }
  get lastRecallMissedAt(): Date | null { return this._lastRecallMissedAt; }
  get createdAt(): Date { return this._createdAt; }
  get updatedAt(): Date { return this._updatedAt; }
}
