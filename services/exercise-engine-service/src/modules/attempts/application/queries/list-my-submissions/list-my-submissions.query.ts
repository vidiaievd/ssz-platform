import type {
  MySubmissionsCursor,
  MySubmissionsStatus,
} from '../../../domain/repositories/attempt.repository.js';

export type { MySubmissionsStatus };

export const MY_SUBMISSIONS_STATUSES: readonly MySubmissionsStatus[] = [
  'all',
  'pending',
  'returned',
  'approved',
  'self',
];

/** One learner's own submissions — plan 47.1, screen E of the review handoff. */
export class ListMySubmissionsQuery {
  constructor(
    public readonly userId: string,
    public readonly status: MySubmissionsStatus,
    public readonly limit: number,
    public readonly after: MySubmissionsCursor | null,
  ) {}
}
