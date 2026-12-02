import type { UserDataExportContent } from '@ssz/contracts';

export interface IUserDataExportReader {
  /**
   * Everything kept here about the user, as plain rows (plan 96, step 14). The tables are the ones
   * EraseOwnerAssetsHandler touches on `auth.user.deleted` — a table added to one belongs in the other.
   * A user never seen answers empty sections.
   */
  read(userId: string): Promise<UserDataExportContent>;
}

export const USER_DATA_EXPORT_READER = Symbol('USER_DATA_EXPORT_READER');
