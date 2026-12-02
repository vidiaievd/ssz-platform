import type { Result } from '../../../../shared/kernel/result.js';
import type { DataExportView } from '../dto/data-export.view.js';

/** The learner presses «Download my data» (plan 96, step 15). */
export class RequestDataExportCommand {
  constructor(public readonly userId: string) {}
}

export interface ExportRateLimited {
  code: 'EXPORT_RATE_LIMITED';
  nextAllowedAt: string;
}

export type RequestDataExportResult = Result<DataExportView, ExportRateLimited>;
