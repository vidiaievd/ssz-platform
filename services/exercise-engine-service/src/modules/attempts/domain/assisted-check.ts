import { TEMPLATE_CODE as READ_ALOUD } from '@ssz/shared-kernel/read-aloud';
import type { AiFeedback } from '@ssz/contracts';

/**
 * Whether a rehearsal («Проверить», plan 84) helped the learner to the answer they will hand in
 * (plan 91, 1.8-95).
 *
 * A model's remark on a text names the mistake and usually the fix; once the learner has read it,
 * the answer that counts is partly the model's, and memory must not read its success as unaided
 * recall. A rehearsal with no remark proved the draft was right as the learner wrote it, and helps
 * nothing.
 *
 * `read_aloud` never counts: its rehearsal lists the words heard, a hint cannot be copied into a
 * reading, and a new take is the learner's own performance, measured again at hand-in.
 */
export function rehearsalAssists(templateCode: string, feedback: Pick<AiFeedback, 'items'>): boolean {
  if (templateCode === READ_ALOUD) return false;
  return (feedback.items ?? []).length > 0;
}
