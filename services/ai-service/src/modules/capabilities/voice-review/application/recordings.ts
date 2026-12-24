import { setTimeout as sleep } from 'node:timers/promises';
import type { IRecordingAudioSource } from './ports/recording-audio.source.js';

/**
 * Pauses between asks for recordings media is still converting. A take is uploaded, then
 * submitted — the speech variant may be seconds behind the event.
 */
export const DEFAULT_RECORDING_WAITS_MS = [5_000, 10_000, 15_000];

/** Every take's speech WAV by prompt, or why the work cannot be heard whole. */
export type Recordings = { kind: 'ready'; wavs: Map<string, Uint8Array> } | { kind: 'missing' | 'not_ready' };

/**
 * Every prompt's speech WAV, asking again while media is still converting a take. Throws when
 * media cannot answer — before any model call, so the event's redelivery is the retry.
 */
export async function fetchRecordings(
  source: IRecordingAudioSource,
  prompts: ReadonlyArray<{ itemId: string; assetId: string }>,
  waitsMs: readonly number[],
): Promise<Recordings> {
  const wavs = new Map<string, Uint8Array>();
  for (let round = 0; ; round++) {
    let pending = false;
    for (const prompt of prompts) {
      if (wavs.has(prompt.itemId)) continue;
      const audio = await source.fetch(prompt.assetId);
      if (audio.kind === 'missing') return { kind: 'missing' };
      if (audio.kind === 'pending') pending = true;
      else wavs.set(prompt.itemId, audio.wav);
    }
    if (!pending) return { kind: 'ready', wavs };
    const wait = waitsMs[round];
    if (wait === undefined) return { kind: 'not_ready' };
    await sleep(wait);
  }
}
