// Application-level DTO — no HTTP/Swagger decorators, no Prisma types.
// Returned by query handlers and consumed by presentation layer.
export class ProfileDto {
  id: string;
  userId: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
  bio?: string;
  timezone: string;
  uiLocale: string;
  /** `null` = the interface language (plan 97, Р5). */
  explanationLanguage: string | null;
  guardianAccountId?: string;
  dateOfBirth?: Date;
  languagesOfInterest: string[];
  createdAt: Date;
  updatedAt: Date;
  hasStudentProfile: boolean;
  hasTutorProfile: boolean;
  hasTeachingProfile: boolean;
}
