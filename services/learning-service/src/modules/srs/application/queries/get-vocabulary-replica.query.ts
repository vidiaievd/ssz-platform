import type { SrsContentType } from '../../domain/entities/review-card.entity.js';

/**
 * Which cards a replica carries.
 *
 * - `vocabulary` — words only: the copy VoxOrd's offline plan B1 started with, kept for
 *   builds that read every card of the copy as a word.
 * - `all` — every card the learner is shown (words, exercises, gaps), so a client's own
 *   count matches the server's `dueNowCount` (platform plan 91, 1.8-75, OQ-137 (a)).
 */
export type ReplicaScope = 'vocabulary' | 'all';

/** Card types a replica of the scope carries. Shadow types are never in a copy. */
export const REPLICA_CONTENT_TYPES: Record<ReplicaScope, readonly SrsContentType[]> = {
  vocabulary: ['VOCABULARY_WORD'],
  all: ['VOCABULARY_WORD', 'EXERCISE', 'EXERCISE_GAP'],
};

/**
 * Every card of the user in the scope with its full FSRS state, plus the day's review
 * budget — what a client keeps to go on reviewing without the server (VoxOrd offline plan,
 * B1). The `vocabulary` copy carries the lexical track's budget; the `all` copy the day as a
 * whole, as `/srs/due` without a track answers it (platform plan 91, 1.8-77).
 */
export class GetVocabularyReplicaQuery {
  constructor(
    public readonly userId: string,
    public readonly scope: ReplicaScope = 'vocabulary',
  ) {}
}
