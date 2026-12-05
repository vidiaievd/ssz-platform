import type { SpeechFeatures } from './model-features.js';
import { audible, recordingLevel } from './recording-level.js';
import type { SpeechRequest } from './speech-request.js';
import type { SpeechResult } from './speech-result.js';

/**
 * Whether a plain recognizer's answer is a failure to hear rather than a hearing (plan 91,
 * 1.8-79): no word at all in a recording a voice can be heard in.
 *
 * NB-Whisper can end a whole window at once when its start is hard for it — a passage read
 * clearly came back empty, and the reading check counted it as "0 % read". A call that assessed
 * pronunciation (Azure, asked for it) is not judged so: it heard against the reference text,
 * and its "nothing matched" is an answer the drills show the learner ("word not heard"). Azure
 * asked for plain recognition is judged as any plain recognizer.
 *
 * A recording that cannot be measured is not judged either: the router does not refuse what
 * it cannot tell.
 */
export function heardNothingInVoice(
  result: SpeechResult,
  request: Pick<SpeechRequest, 'audio' | 'pronunciation'>,
  features: SpeechFeatures,
): boolean {
  if ((request.pronunciation && features.pronunciation) || result.words.length > 0) return false;
  const level = recordingLevel(request.audio.data);
  return level !== null && audible(level);
}
