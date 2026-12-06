import { Result } from '../kernel/result.js';
import type { IMediaAssets } from './ports/media-assets.port.js';
import type { IWordReferences, ReferenceSound } from './ports/pronunciation-trainer.port.js';

/**
 * A word's reference as a client plays it (plan 95, step 4; plan 91, П-23):
 * - `ok` — a signed link to the clip (WAV, silence trimmed), and on its time axis the length,
 *   the 100-point waveform and the sounds;
 * - `none` — no reference for this word, and why (`tone_mismatch`, `not_in_lexicon`,
 *   `tone_ambiguous`, …): the screen says so, or shows no button.
 */
export type LinkedWordReference =
  | {
      status: 'ok';
      word: string;
      voice: string;
      clipUrl: string;
      expiresAt: string;
      durationMs: number;
      peaks: number[];
      sounds: ReferenceSound[] | null;
      tone: 1 | 2 | null;
    }
  | { status: 'none'; word: string; reason: string; tone: 1 | 2 | null };

/**
 * media-service's word reference — made on the first ask for every learner, by the platform —
 * with a playable link signed now. One place for the trainer of a reading and the pronunciation
 * session. `unavailable`: media-service (or the synthesis behind it) did not answer, nothing is
 * known about the word; ask again.
 */
export async function linkWordReference(
  references: IWordReferences,
  media: IMediaAssets | null,
  language: string,
  word: string,
): Promise<Result<LinkedWordReference, 'unavailable'>> {
  const asked = await references.reference(language, word);
  if (asked.isFail) return Result.fail('unavailable');
  const answer = asked.value;
  if (answer.status !== 'ok') return Result.ok({ status: 'none', word, reason: answer.reason, tone: answer.tone });

  if (media === null) return Result.fail('unavailable');
  const played = await media.playback([answer.assetId]);
  const link = played.isOk ? played.value.find((p) => p.id === answer.assetId) : undefined;
  if (!link) return Result.fail('unavailable');
  return Result.ok({
    status: 'ok',
    word,
    voice: answer.voice,
    clipUrl: link.url,
    expiresAt: link.expiresAt,
    durationMs: answer.durationMs,
    peaks: answer.peaks,
    sounds: answer.sounds,
    tone: answer.tone,
  });
}
