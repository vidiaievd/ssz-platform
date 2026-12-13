import type { AiVerdict } from '../../../domain/ai-verdict.js';
import type { AiDraftMark, AiDraftRemark } from '../../../domain/entities/attempt-ai-draft.entity.js';

/** ai-service's one write onto an attempt's advisory record (plan 91, 1.8-91). */
export type AdvisoryWrite =
  | {
      status: 'ready';
      items: AiDraftRemark[];
      summary: string | null;
      marks: AiDraftMark[] | null;
      verdict: AiVerdict;
    }
  | { status: 'failed'; errorCode: string }
  | { status: 'refused'; reason: string };

/** Which call wrote it; all null when nothing was called (an unaskable answer, the gate). */
export interface AdvisoryWriteMeta {
  aiCallId: string | null;
  providerId: string | null;
  modelId: string | null;
  promptVersion: string | null;
}

export class PutAiAdvisoryCommand {
  constructor(
    readonly attemptId: string,
    readonly write: AdvisoryWrite,
    readonly meta: AdvisoryWriteMeta,
  ) {}
}
