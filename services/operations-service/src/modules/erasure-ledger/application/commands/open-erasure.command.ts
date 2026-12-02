/** `auth.user.deleted` arrived: open (or date) the user's row of the erasure ledger. */
export class OpenErasureCommand {
  constructor(
    readonly userId: string,
    readonly deletedAt: Date,
  ) {}
}
