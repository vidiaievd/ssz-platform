import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import { IntervalJob } from '../../../../common/jobs/interval-job.js';
import type { AppConfig } from '../../../../config/configuration.js';
import {
  OPS_JOB_REPORTER,
  type IOpsJobReporter,
} from '../../../../shared/application/ports/ops-job-reporter.port.js';
import { AcceptAiVerdictsAtTermCommand } from '../../application/commands/accept-ai-verdicts-at-term/accept-ai-verdicts-at-term.command.js';
import type { AcceptAiVerdictsAtTermResult } from '../../application/commands/accept-ai-verdicts-at-term/accept-ai-verdicts-at-term.handler.js';

/**
 * Closes school work whose model verdict ran out of term (plan 80, step 4). A timer rather
 * than something a request triggers: the term runs out while nobody is asking, which is the
 * whole point of having one. Reported as `exercise-engine.ai_verdict_term` (plan 96, step 17).
 */
@Injectable()
export class AiVerdictTermJob extends IntervalJob {
  private readonly batch: number;

  constructor(
    private readonly commandBus: CommandBus,
    config: ConfigService<AppConfig>,
    @Inject(OPS_JOB_REPORTER) private readonly reporter: IOpsJobReporter,
  ) {
    const terms = config.get<AppConfig['reviewTerms']>('reviewTerms')!;
    super(terms.intervalMs);
    this.batch = terms.batch;
  }

  protected async tick(): Promise<void> {
    const startedAt = new Date();
    let result: AcceptAiVerdictsAtTermResult;
    try {
      result = await this.commandBus.execute(new AcceptAiVerdictsAtTermCommand(startedAt, this.batch));
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      await this.reporter.report('ai_verdict_term', { startedAt, quiet: false, outcome: 'failed', error });
      throw err;
    }
    // A skipped card waits for its teacher's claim to lapse: not a failure, and not a change either.
    await this.reporter.report('ai_verdict_term', {
      startedAt,
      quiet: result.accepted === 0,
      summary: { accepted: result.accepted, skipped: result.skipped },
    });
  }
}
