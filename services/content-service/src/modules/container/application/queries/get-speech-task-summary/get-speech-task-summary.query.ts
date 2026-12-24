import type { AtomCoverageVersionScope } from '../get-atom-coverage/get-atom-coverage.query.js';

export class GetSpeechTaskSummaryQuery {
  constructor(
    public readonly containerId: string,
    public readonly version: AtomCoverageVersionScope,
    public readonly locale: string,
  ) {}
}
