/** The account is gone for good (`auth.user.deleted`): its requests go too, a running one included. */
export class EraseUserDataExportsCommand {
  constructor(public readonly userId: string) {}
}
