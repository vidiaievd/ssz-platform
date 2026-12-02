import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { parseErasureReport } from '../../domain/erasure.js';
import {
  ERASURE_REPOSITORY,
  type IErasureRepository,
  type RecordReportOutcome,
} from '../../domain/erasure.repository.js';
import { RecordErasureReportCommand } from './record-erasure-report.command.js';

export type RecordErasureReportResult = RecordReportOutcome | 'malformed';

/** Stores one erasure report; a payload that is not a report of that service is refused, not stored. */
@CommandHandler(RecordErasureReportCommand)
export class RecordErasureReportHandler
  implements ICommandHandler<RecordErasureReportCommand, RecordErasureReportResult>
{
  private readonly logger = new Logger(RecordErasureReportHandler.name);

  constructor(@Inject(ERASURE_REPOSITORY) private readonly erasures: IErasureRepository) {}

  async execute(command: RecordErasureReportCommand): Promise<RecordErasureReportResult> {
    const parsed = parseErasureReport(command.fromService, command.payload);
    if (!parsed) return 'malformed';
    const { outcome, completed } = await this.erasures.recordReport(
      command.eventId,
      parsed.userId,
      parsed.report,
      new Date(),
    );
    if (completed) this.logger.log(`erasure of ${parsed.userId} complete — every service reported`);
    return outcome;
  }
}
