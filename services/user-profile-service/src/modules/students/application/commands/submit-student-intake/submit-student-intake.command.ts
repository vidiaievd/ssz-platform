import type { StudentIntakeAnswers } from '../../../domain/intake/student-intake.js';

export class SubmitStudentIntakeCommand {
  constructor(
    readonly userId: string,
    readonly answers: StudentIntakeAnswers,
  ) {}
}
