import { DIAGNOSTIC } from './diagnostic/diagnostic.capability.js';
import type { CapabilityDefinition } from './domain/capability.js';
import { PRACTICE, PRACTICE_VOICE } from './practice/practice.capability.js';
import { PROSODY_MARKUP } from './prosody-markup/prosody-markup.capability.js';
import { PRONUNCIATION_EXPLAIN, VOICE_REVIEW_EXPLAIN } from './pronunciation-explain/pronunciation-explain.capability.js';
import { REFERENCE_CHECK, REFERENCE_SYNTHESIS } from './reference-synthesis/reference-synthesis.capability.js';
import { REVIEW_ADVISORY } from './review-advisory/review-advisory.capability.js';
import { REVIEW_DIRECT } from './review-direct/review-direct.capability.js';
import { REVIEW_DRAFT } from './review-draft/review-draft.capability.js';
import { SPEECH_REVIEW, SPEECH_REVIEW_HEARING, SPEECH_REVIEW_SECOND_HEARING } from './speech-review/speech-review.capability.js';
import { TONEME_CHECK } from './toneme-check/toneme-check.capability.js';
import { STUDENT_ASSIST } from './student-assist/student-assist.capability.js';
import { VOICE_REVIEW, VOICE_REVIEW_PRONUNCIATION } from './voice-review/voice-review.capability.js';

/**
 * Every capability the service knows. An agent joins this list in its own plan (79–83),
 * together with its requirements; until then nothing can be bound to its code.
 */
export const CAPABILITIES: readonly CapabilityDefinition[] = [
  DIAGNOSTIC,
  REVIEW_DRAFT,
  REVIEW_DIRECT,
  REVIEW_ADVISORY,
  SPEECH_REVIEW,
  SPEECH_REVIEW_HEARING,
  SPEECH_REVIEW_SECOND_HEARING,
  VOICE_REVIEW,
  VOICE_REVIEW_PRONUNCIATION,
  STUDENT_ASSIST,
  PRACTICE,
  PRACTICE_VOICE,
  PRONUNCIATION_EXPLAIN,
  VOICE_REVIEW_EXPLAIN,
  REFERENCE_SYNTHESIS,
  REFERENCE_CHECK,
  TONEME_CHECK,
  PROSODY_MARKUP,
];

export function findCapability(code: string): CapabilityDefinition | null {
  return CAPABILITIES.find((c) => c.code === code) ?? null;
}
