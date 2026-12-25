import type { GatewayRequest } from '../../../gateway/application/model-router.js';
import type { SpeechReviewInput } from '../domain/speech-review.js';
import { speechReviewRequestV2 } from './speech-review.v2.js';

/**
 * `speech_review@3` (plan 104, К3): v2, with the reasons and the summary held to the rules of the
 * remarks. `ruleOnRemark` throws a remark away, but nothing in the code reads a reason or a summary:
 * under v2 a summary asked for a compound to be «spelled» right, and a mark went down for words both
 * recognizers had misheard.
 */
const REASONS_FOLLOW_REMARKS = [
  '',
  'What may not be a remark may not be anywhere else either. Rules:',
  '- Words that make no sense in the situation were misheard, also where both recognizers wrote the same: the',
  '  learner said something that fits. Do not report them, call them meaningless or guess at the right ones.',
  '- Neither a `reason` nor the `summary` speaks of such words, of spelling, of a compound written apart, of a',
  '  weak ending, of a name, a number or a technical term, and none of these ever lowers a mark.',
  '- A `reason` or the `summary` names an error of language only when it is one of your `items`. When there are',
  '  none, neither hints at errors, slips or inaccuracies. What a level asks for and the answer does not have',
  '  is not an error: say plainly what is missing.',
].join('\n');

export function speechReviewRequestV3(input: SpeechReviewInput): GatewayRequest {
  const request = speechReviewRequestV2(input);
  return { ...request, system: request.system + '\n' + REASONS_FOLLOW_REMARKS };
}
