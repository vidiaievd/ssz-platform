import type { UserDataExportSection, UserDataService } from '@ssz/contracts';

export const USER_DATA_SOURCE = Symbol('USER_DATA_SOURCE');

/**
 * One service's section of a user's data (`GET internal/users/:userId/export`, plan 96, steps 13–14).
 * Throws on anything but a 2xx answer of the right shape: a missing section fails the whole export.
 */
export interface IUserDataSource {
  /** `email` is passed where the service also keeps rows by address (notification, organization). */
  fetch(service: UserDataService, userId: string, email: string | null): Promise<UserDataExportSection>;
}
