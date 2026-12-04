import type { IntakeProblem } from '../intake/student-intake.js';

/** The questionnaire breaks a rule of `checkStudentIntake` — answered 422 with the problem's code. */
export class StudentIntakeInvalidException extends Error {
  constructor(readonly problem: IntakeProblem) {
    super(`Questionnaire refused: ${problem.code} at ${problem.field}`);
    this.name = 'StudentIntakeInvalidException';
  }
}
