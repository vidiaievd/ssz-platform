/** The rules a review of this attempt named stay close after the attempt itself rated their cards (plan 104, К4). */
export class KeepFlaggedAtomsNearCommand {
  constructor(
    public readonly userId: string,
    public readonly attemptId: string,
  ) {}
}
