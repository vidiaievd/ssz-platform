import type { Profile } from '../../../profiles/domain/entities/profile.entity.js';
import type { StudentProfile } from '../../domain/entities/student-profile.entity.js';

/** Saves a questionnaire's two aggregates — the profile and its student part — in one transaction. */
export interface IStudentIntakeWriter {
  save(profile: Profile, studentProfile: StudentProfile): Promise<void>;
}

export const STUDENT_INTAKE_WRITER = Symbol('STUDENT_INTAKE_WRITER');
