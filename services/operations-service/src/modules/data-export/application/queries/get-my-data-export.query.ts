import type { DataExportView } from '../dto/data-export.view.js';

export class GetMyDataExportQuery {
  constructor(public readonly userId: string) {}
}

export interface MyDataExport {
  /** The newest request, whatever its status; `null` before the first. */
  latest: DataExportView | null;
  /** When the button opens again; `null` = it is open now. */
  nextAllowedAt: string | null;
}
