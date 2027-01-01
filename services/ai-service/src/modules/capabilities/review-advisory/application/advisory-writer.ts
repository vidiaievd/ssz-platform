import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { DraftWriteMeta } from '../../review-draft/application/ports/review-attempts.client.js';
import {
  ADVISORY_ATTEMPTS_CLIENT,
  type AdvisoryToWrite,
  type IAdvisoryAttemptsClient,
} from './ports/advisory-attempts.client.js';

export type AdvisoryReviewOutcome =
  /** Nothing to do: settled already, a school's work, or no advisory asked. The reason, for the log. */
  | { kind: 'skipped'; reason: string }
  /** The record is settled: `ready` with remarks, or `failed` / `refused` with the cause. */
  | { kind: 'settled'; status: AdvisoryToWrite['status']; cause: string | null; remarks: number; aiCallId: string | null }
  /** The engine refused the write (settled meanwhile, a verdict it cannot read). */
  | { kind: 'refused_by_engine'; code: string; aiCallId: string | null }
  /** The engine could not be reached after the retry; the record stays waiting. */
  | { kind: 'write_lost'; aiCallId: string | null };

const WRITE_ATTEMPTS = 2;
/** Pause before the second write; a token so tests need not wait. */
export const ADVISORY_WRITE_RETRY_MS = Symbol('ADVISORY_WRITE_RETRY_MS');

/** Settles an attempt's advisory record — the one write both advisory agents end with. */
@Injectable()
export class AdvisoryWriter {
  private readonly logger = new Logger(AdvisoryWriter.name);

  constructor(
    @Inject(ADVISORY_ATTEMPTS_CLIENT) private readonly attempts: IAdvisoryAttemptsClient,
    @Optional() @Inject(ADVISORY_WRITE_RETRY_MS) private readonly retryMs: number = 1_000,
  ) {}

  /**
   * A ready review the engine cannot read is as good as no answer: it is settled as failed, so the
   * screen stops waiting. A record settled meanwhile refuses that too, harmlessly.
   */
  async settle(attemptId: string, advisory: AdvisoryToWrite, meta: DraftWriteMeta | null): Promise<AdvisoryReviewOutcome> {
    const outcome = await this.write(attemptId, advisory, meta);
    if (outcome.kind !== 'refused_by_engine' || advisory.status !== 'ready' || outcome.code === 'ADVISORY_EXISTS') return outcome;
    const failed = await this.write(attemptId, { status: 'failed', errorCode: `engine_${outcome.code.toLowerCase()}` }, meta);
    return failed.kind === 'settled' ? failed : outcome;
  }

  /** Writes the record, retrying once: after a paid call a redelivery would ask the model again. */
  private async write(attemptId: string, advisory: AdvisoryToWrite, meta: DraftWriteMeta | null): Promise<AdvisoryReviewOutcome> {
    const aiCallId = meta?.aiCallId ?? null;
    for (let attempt = 1; ; attempt++) {
      try {
        const written = await this.attempts.putAdvisory(attemptId, advisory, meta);
        if (!written.written) return { kind: 'refused_by_engine', code: written.code, aiCallId };
        return {
          kind: 'settled',
          status: advisory.status,
          cause: advisory.status === 'failed' ? advisory.errorCode : advisory.status === 'refused' ? advisory.reason : null,
          remarks: advisory.status === 'ready' ? advisory.items.length : 0,
          aiCallId,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const label = `Advisory review of ${attemptId}${aiCallId ? ` (call ${aiCallId})` : ''}`;
        if (attempt >= WRITE_ATTEMPTS) {
          this.logger.error(`${label} lost: ${message}`);
          return { kind: 'write_lost', aiCallId };
        }
        this.logger.warn(`${label} not written, retrying: ${message}`);
        await new Promise((resolve) => setTimeout(resolve, this.retryMs));
      }
    }
  }
}
