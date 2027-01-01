import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { SRS_REPOSITORY, type ISrsRepository } from '../../domain/repositories/srs-repository.interface.js';
import {
  ATOM_FLAG_LOG,
  type AtomFlagSource,
  type IAtomFlagLog,
} from '../../domain/repositories/atom-flag-log.interface.js';
import { ATOM_CARD_TYPES } from '../../domain/entities/review-card.entity.js';
import { CLOCK, type IClock } from '../../../../shared/application/ports/clock.port.js';
import { FLAG_PULL_MS } from './apply-flagged-atoms.handler.js';
import { KeepFlaggedAtomsNearCommand } from './keep-flagged-atoms-near.command.js';

/** The flags sent together with the verdict that rates the attempt, not before it. */
const SENT_WITH_THE_RATING: readonly AtomFlagSource[] = ['ai_review', 'ai_advisory'];

/**
 * A review's flags and the rating of the same work leave the engine together and arrive on two
 * queues, in either order. On a rule the exercise itself targets, a rating that lands second
 * reschedules the card and the flag's pull is gone. So after an attempt has rated its atoms, the
 * ones its review named are pulled again; a flag that lands second pulls by itself.
 */
@CommandHandler(KeepFlaggedAtomsNearCommand)
export class KeepFlaggedAtomsNearHandler implements ICommandHandler<KeepFlaggedAtomsNearCommand, void> {
  constructor(
    @Inject(SRS_REPOSITORY) private readonly repo: ISrsRepository,
    @Inject(ATOM_FLAG_LOG) private readonly flags: IAtomFlagLog,
    @Inject(CLOCK) private readonly clock: IClock,
  ) {}

  async execute({ userId, attemptId }: KeepFlaggedAtomsNearCommand): Promise<void> {
    const now = this.clock.now();
    for (const { atomType, atomId } of await this.flags.namedOn(userId, attemptId, SENT_WITH_THE_RATING)) {
      const contentType = ATOM_CARD_TYPES[atomType];
      const card = contentType ? await this.repo.findByUserAndContent(userId, contentType, atomId) : null;
      if (card?.pullDueTo(new Date(now.getTime() + FLAG_PULL_MS), now)) await this.repo.savePulledDue(card);
    }
  }
}
