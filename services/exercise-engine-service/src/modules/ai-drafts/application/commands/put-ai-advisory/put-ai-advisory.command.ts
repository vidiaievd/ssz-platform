import type { AiVerdict } from '../../../domain/ai-verdict.js';
import type { AiDraftMark, AiDraftRemark } from '../../../domain/entities/attempt-ai-draft.entity.js';
import type { ProposedSpeechPrompt } from '../../../domain/speech-verdict.js';
import type { SpeechMark } from '../../../../attempts/domain/speech-task.js';

/** ai-service's one write onto an attempt's advisory record (plan 91, 1.8-91). */
export type AdvisoryWrite =
  | {
      status: 'ready';
      items: AiDraftRemark[];
      summary: string | null;
      marks: AiDraftMark[] | null;
      /** Null only for a live answer none of which was made out: no model ruled on it. */
      verdict: AiVerdict | null;
      /** A live answer (plan 104): every prompt recorded, reviewed or `unclear`. Absent on a text work. */
      speech?: { prompts: ProposedSpeechPrompt[]; speechMarks: SpeechMark[] } | null;
      /** A text work's speech tasks (plan 104, К4). A live answer's travel inside `speech`. */
      speechMarks?: SpeechMark[];
    }
  | { status: 'failed'; errorCode: string }
  /** `availableAt` — when the month's pool is refilled, if that is why. */
  | { status: 'refused'; reason: string; availableAt?: Date | null };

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
