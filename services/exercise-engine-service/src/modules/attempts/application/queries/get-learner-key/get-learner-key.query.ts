import type { Attempt } from '../../../domain/entities/attempt.entity.js';

/**
 * The answer key the owner of a closed free-form attempt may read (plan 91, step 1a.3a).
 * Takes the attempt already loaded and checked for ownership by `GetAttemptByIdQuery`.
 */
export class GetLearnerKeyQuery {
  constructor(public readonly attempt: Attempt) {}
}
