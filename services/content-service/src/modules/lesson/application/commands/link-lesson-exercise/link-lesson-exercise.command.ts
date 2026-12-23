export class LinkLessonExerciseCommand {
  constructor(
    public readonly userId: string,
    public readonly lessonId: string,
    public readonly exerciseId: string,
  ) {}
}
