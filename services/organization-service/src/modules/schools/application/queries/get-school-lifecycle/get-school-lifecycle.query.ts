/**
 * Where a school stands, for anyone signed in (plan 91, OQ-139): a learner without a school who
 * studies a publisher's course reads it to see that the school is suspended or closing.
 */
export class GetSchoolLifecycleQuery {
  constructor(public readonly schoolId: string) {}
}
