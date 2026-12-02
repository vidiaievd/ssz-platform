import type { AdminActor } from '../../../../shared/application/admin-audit.js';

/**
 * Support makes an extra archive of a user's data (plan 96, step 17; level `super`): past the learner's
 * 30-day limit, on the trail with its reason. The archive goes to the learner as theirs does — a letter
 * and the «Security» screen; support never downloads it.
 */
export class RequestSupportExportCommand {
  constructor(
    readonly actor: AdminActor,
    readonly userId: string,
    readonly reason: string,
  ) {}
}
