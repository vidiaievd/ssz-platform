import type { GatewayRequest } from '../../../gateway/application/model-router.js';
import { speechReviewSchema, verifySpeechReview, type SpeechReviewInput } from '../domain/speech-review.js';
import { systemPromptV1, userMessageV1 } from './speech-review.v1.js';

/**
 * `speech_review@2` (plan 104, К3): v1 and a last word on what the learner reads. In the first paid
 * run of v1 one review of four came in the language learnt, a summary advised clearer pronunciation,
 * and a reason named what the recognizers heard differently. The rules stood only among those of the
 * remarks, so they are said once more for every text to the learner, at the end of the prompt and
 * on the fields themselves. What a remark or a mark is stays v1's, word for word.
 */
function learnerTextRules({ commentLanguage }: SpeechReviewInput): string {
  return [
    '',
    'What the learner reads: every `comment`, every `reason` and the `summary`. Rules:',
    `- Write each of them in ${commentLanguage}, whatever language the work, its rubric and its tasks are in. Only`,
    '  words you quote as an example stay in the language learnt.',
    '- Write about what was said: its content, grammar, word order and choice of words. Never about how it',
    '  sounded: no word on pronunciation, accent, clarity of speech, intonation, pace or pauses — not as a',
    '  fault, not as praise, not as advice on what to work on next.',
    '- Never let the learner know of the recognizers: no word on a transcript, on recognition, on words heard',
    '  in two ways, unclear or misheard, nor that you overlooked any. Where a stretch is unclear, write about',
    '  the rest of the answer as if that were all of it.',
    '- When there is nothing to correct, the one thing to work on next is something to say more of or in',
    '  another way.',
  ].join('\n');
}

export function speechReviewRequestV2(input: SpeechReviewInput): GatewayRequest {
  const note = `. In ${input.commentLanguage}; nothing about pronunciation or recognition`;
  return {
    system: systemPromptV1(input) + '\n' + learnerTextRules(input),
    messages: [{ role: 'user', parts: [{ type: 'text', text: userMessageV1(input) }] }],
    responseSchema: { name: 'speech_review', schema: speechReviewSchema(input, note), verify: verifySpeechReview },
  };
}
