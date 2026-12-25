import type { GatewayRequest } from '../../../gateway/application/model-router.js';
import { withAtomCatalog, type AtomCatalog } from '../../grammar-atoms/domain/atom-catalog.js';
import type { SpeechReviewInput } from '../domain/speech-review.js';
import { speechReviewRequestV1 } from './speech-review.v1.js';
import { speechReviewRequestV2 } from './speech-review.v2.js';
import { speechReviewRequestV3 } from './speech-review.v3.js';

/** Prompt versions of `speech_review`, as an admin names them on the binding. */
const VERSIONS: Record<string, (input: SpeechReviewInput) => GatewayRequest> = {
  'speech_review@1': speechReviewRequestV1,
  'speech_review@2': speechReviewRequestV2,
  'speech_review@3': speechReviewRequestV3,
};

export const SPEECH_REVIEW_PROMPT_VERSIONS: readonly string[] = Object.keys(VERSIONS);

/**
 * The request for one work under a prompt version, with the grammar atoms the learner has reached
 * — once they confirm the review, the rules its remarks name come back sooner (Р11). The binding
 * check keeps unknown versions out.
 */
export function speechReviewRequest(promptVersion: string, input: SpeechReviewInput, catalog: AtomCatalog): GatewayRequest {
  const build = VERSIONS[promptVersion];
  if (!build) throw new Error(`speech_review has no prompt version "${promptVersion}"`);
  return withAtomCatalog(build(input), catalog);
}
