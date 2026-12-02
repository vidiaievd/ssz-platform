/** The user's section of their data export (GDPR art. 15 / 20), asked by operations-service. */
export class ExportUserDataQuery {
  constructor(readonly userId: string) {}
}
