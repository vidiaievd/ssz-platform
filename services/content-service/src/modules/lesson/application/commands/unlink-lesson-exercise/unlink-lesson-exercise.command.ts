export class UnlinkLessonExerciseCommand {
  constructor(
    public readonly lessonId: string,
    public readonly exerciseId: string,
  ) {}
}
