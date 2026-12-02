/** The user's section of their data export (GDPR art. 15 / 20), asked by operations-service. */
export class ExportUserDataQuery {
  constructor(
    readonly userId: string,
    /** The account address, for rows kept by address before the account existed (invitations). */
    readonly email: string | null,
  ) {}
}
