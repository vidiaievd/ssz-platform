export class UpdateProfileCommand {
  constructor(
    readonly userId: string,
    readonly displayName?: string,
    readonly firstName?: string,
    readonly lastName?: string,
    readonly avatarUrl?: string,
    readonly bio?: string,
    readonly timezone?: string,
    readonly uiLocale?: string,
    readonly guardianAccountId?: string,
    readonly dateOfBirth?: Date,
    readonly languagesOfInterest?: string[],
    /** `null` clears it (plan 97, Р5). */
    readonly explanationLanguage?: string | null,
  ) {}
}
