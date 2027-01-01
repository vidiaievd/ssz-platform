import type { GatewayCall } from '../../../gateway/application/ai-gateway.js';
import type { CallContext } from '../../../ledger/domain/ai-call.js';
import { describeCall, type CallReport } from '../../application/describe-call.js';
import type { DraftWriteMeta } from '../../review-draft/application/ports/review-attempts.client.js';
import type { AdvisoryToWrite } from './ports/advisory-attempts.client.js';

/** The ledger's surface for advisory reviews of a learner studying alone. */
export const SELF_STUDY_ADVISORY_SURFACE = 'self_study_advisory';

/** Engine skips that mean the work can never be asked about: settled as `failed`, so nobody waits. */
export const UNASKABLE_SKIPS: ReadonlySet<string> = new Set(['TEMPLATE_NOT_SUPPORTED', 'EXERCISE_GONE']);

/** Gateway outcomes where no model was asked because the payer may not ask one. */
const REFUSED_OUTCOMES = new Set<CallReport['outcome']>(['disabled', 'refused_policy', 'refused_quota']);

/**
 * What a call settles the advisory record with: the review `ready` reads from the model's checked
 * answer, or why there is none — a refusal, a failure — and which call it was.
 */
export function settlementOf(
  capability: string,
  context: CallContext,
  call: GatewayCall,
  ready: (data: unknown) => Extract<AdvisoryToWrite, { status: 'ready' }>,
): { advisory: AdvisoryToWrite; meta: DraftWriteMeta } {
  const report = describeCall(capability, context, call);
  const meta: DraftWriteMeta = {
    aiCallId: report.callId,
    providerId: calledProviderId(call),
    modelId: report.answeredBy?.modelId ?? null,
    promptVersion: report.promptVersion,
  };
  // No model reached: switched off, refused by the gate, every model skipped, the tariff unreadable.
  if (report.answeredBy === null) {
    const cause = report.errorCode ?? report.outcome;
    return REFUSED_OUTCOMES.has(report.outcome)
      ? { advisory: { status: 'refused', reason: cause, availableAt: renewsAt(call) }, meta }
      : { advisory: { status: 'failed', errorCode: cause }, meta };
  }
  return report.outcome === 'ok' && report.output?.kind === 'structured'
    ? { advisory: ready(report.output.data), meta }
    : { advisory: { status: 'failed', errorCode: report.errorCode ?? 'invalid_response' }, meta };
}

/** When a spent allowance renews; null for any other refusal. */
function renewsAt({ routed }: GatewayCall): Date | null {
  if (routed.isOk || routed.error.kind !== 'refused') return null;
  return ('periodEnd' in routed.error ? routed.error.periodEnd : null) ?? null;
}

function calledProviderId({ routed }: GatewayCall): string | null {
  if (routed.isOk) return routed.value.model.model.providerId;
  return routed.error.kind === 'error' ? routed.error.model.model.providerId : null;
}
