import { readWav } from './wav.js';

/*
 * The take's loudness, frame by frame, for the client to draw (plan 91, 1.8-107).
 *
 * A session's verdict shows the learner's wave of the step's word beside the reference's. The
 * client had only media's peaks: 100 points over the whole take, so the 0.4–0.6 s of the word in
 * a 4–5 s take (frame phrase + the auto-stop's silence) was 9–14 bars against the reference's 100.
 * Media's peaks are read as they are by other screens, so the finer drawing comes with the verdict:
 * the take ai-service already reads.
 *
 * The axis is the whole recording before the trim — the one Azure's times are moved back onto
 * (`shiftSpeechResult`), so the client cuts the word out by the same times. 1.8-121: in 20 ms
 * frames of the largest sample a word was 21–29 bars nearly all of full height beside the
 * reference's 100 — a frame of a voiced sound always holds a peak near the top. So 10 ms frames
 * (a word of 0.5 s is 50 bars) and each frame's RMS, scaled so the loudest frame is 1: a vowel
 * stands above its consonants and a stop's closure drops out, as the ear hears them.
 */

export const ENVELOPE_STEP_MS = 10;
/** A take is at most ~15 s (the client's ceiling); a longer one is not drawn this way. */
const MAX_FRAMES = 1_500;

export interface TakeEnvelope {
  stepMs: number;
  /** One per frame from the start of the take, 0..1, two decimals. */
  levels: number[];
}

/** Null when the take cannot be read (not 16-bit PCM, shorter than a frame) or is too long. */
export function takeEnvelope(data: Uint8Array): TakeEnvelope | null {
  const wav = readWav(data);
  if (!wav || wav.format !== 1 || wav.bitsPerSample !== 16 || wav.channels < 1) return null;
  const frameBytes = wav.channels * 2;
  const totalFrames = Math.floor(wav.samples.byteLength / frameBytes);
  const perWindow = Math.round((wav.sampleRate * ENVELOPE_STEP_MS) / 1000);
  if (perWindow === 0) return null;
  // The last, partial window counts too: the take's end is drawn.
  const windows = Math.ceil(totalFrames / perWindow);
  if (windows === 0 || windows > MAX_FRAMES) return null;

  const view = new DataView(wav.samples.buffer, wav.samples.byteOffset, wav.samples.byteLength);
  const rms: number[] = [];
  for (let w = 0; w < windows; w++) {
    const from = w * perWindow * wav.channels;
    const to = Math.min(totalFrames, (w + 1) * perWindow) * wav.channels;
    let sum = 0;
    for (let i = from; i < to; i++) {
      const v = view.getInt16(i * 2, true);
      sum += v * v;
    }
    rms.push(to > from ? Math.sqrt(sum / (to - from)) : 0);
  }
  const loudest = Math.max(...rms);
  return {
    stepMs: ENVELOPE_STEP_MS,
    levels: rms.map((p) => (loudest === 0 ? 0 : Math.round((p / loudest) * 100) / 100)),
  };
}
