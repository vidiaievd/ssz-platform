import type { CapabilityDefinition } from '../domain/capability.js';

/**
 * The two hearings of a live answer — a monologue or a line of a dialogue (plan 104, Р5). Every
 * take is heard by both, neither told what to expect, and only the words both heard are ever
 * remarked on (`compareHearings`).
 *
 * Two agents and not one with a fallback: a fallback replaces a model that failed, while here the
 * second opinion is the point. For the same reason **neither binding should have a fallback** — a
 * take heard twice by one model agrees with itself, and `LiveSpeechHearing` refuses it. Both are
 * sold under `ai.review_advisory` and spend its credits (access `SOLD_UNDER`).
 */
export const SPEECH_REVIEW_HEARING: CapabilityDefinition = {
  code: 'speech_review_hearing',
  modality: 'speech',
  description: 'First hearing of a live answer (NB-Whisper); no fallback — the second hearing must be another model',
  requiredFeatures: { wordTimings: true },
};

export const SPEECH_REVIEW_SECOND_HEARING: CapabilityDefinition = {
  code: 'speech_review_second_hearing',
  modality: 'speech',
  description: 'Second hearing of a live answer (Azure Speech); its words stand where the two differ. No fallback',
  requiredFeatures: { wordTimings: true },
};
