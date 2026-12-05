/**
 * Where the learner's own exercises sit — what the phone needs to open an exercise card of
 * its review queue in the runner (platform plan 91, 1.8-75). Ids only of exercises the
 * learner has worked on in a course; the rest are simply absent from the answer.
 */
export class ListMyPlacementsQuery {
  constructor(
    public readonly userId: string,
    public readonly exerciseIds: readonly string[],
  ) {}
}
