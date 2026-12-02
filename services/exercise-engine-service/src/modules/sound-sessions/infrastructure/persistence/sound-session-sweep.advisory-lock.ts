import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import type { ISoundSessionSweepLock } from '../../application/ports/sound-session.ports.js';

/** Key of the timer's advisory lock. */
const SWEEP_LOCK = 'exercise-engine:sound-session-sweep';

/** A Postgres advisory lock, as organization's lifecycle timer and content's cleanup take it. */
@Injectable()
export class SoundSessionSweepAdvisoryLock implements ISoundSessionSweepLock {
  constructor(private readonly prisma: PrismaService) {}

  async run(work: () => Promise<void>): Promise<boolean> {
    // A transaction-level lock on a connection of its own, held while `work` runs on others: it
    // goes away with the transaction, so a crashed pass never leaves it behind.
    return this.prisma.$transaction(
      async (tx) => {
        const [{ locked }] = await tx.$queryRaw<{ locked: boolean }[]>`
          SELECT pg_try_advisory_xact_lock(hashtextextended(${SWEEP_LOCK}, 0)) AS locked`;
        if (!locked) return false;
        await work();
        return true;
      },
      { maxWait: 10_000, timeout: 30 * 60_000 },
    );
  }
}
