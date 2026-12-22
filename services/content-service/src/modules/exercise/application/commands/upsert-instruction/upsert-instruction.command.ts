export class UpsertExerciseInstructionCommand {
  constructor(
    public readonly userId: string,
    public readonly exerciseId: string,
    /** Undefined: the language the exercise is written in (plan 100, step 3). */
    public readonly instructionLanguage: string | undefined,
    public readonly instructionText: string,
    public readonly hintText?: string | null,
    public readonly textOverrides?: Record<string, unknown> | null,
  ) {}
}
