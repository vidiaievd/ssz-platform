/*
 * Candidate rule for Ф8: the take's own background, by its loud moments.
 *
 * A background (music, a TV, a café) is there when the take begins; the learner's voice comes later and
 * close to the microphone. So the background is described by its peaks, not its quietest moment: the
 * loudest reading of the warm-up, then raised by every later reading that is not voice, held for `holdMs`
 * and let down slowly (a background that went quiet). Voice is a reading `margin` dB over that, for
 * `minSpeechMs` in a row — optionally only if it is voiced (periodic, 80–400 Hz). Once voice has been
 * heard, a reading `belowPeak` dB under the loudest voice is not voice either.
 */
import type { Reading } from './features.mts';

export interface Params {
  warmMs: number;
  margin: number;
  minSpeechMs: number;
  holdMs: number;
  decayDbPerS: number;
  voicingMin: number | null;
  belowPeak: number;
  /** After a voice reading, background is not learned for this long (the voice's own tail). */
  guardMs: number;
  /** A reading this far over the warm-up's quietest is the learner speaking at once — not background. */
  warmJump: number;
  silenceAfterMs: number;
  noSpeechMs: number;
  maxTakeMs: number;
  pollMs: number;
  /** Quantile of the readings heard between takes that the background starts from; null — not used. */
  priorQ: number | null;
  /** Added to that quantile. */
  priorLift?: number;
}

export function quantile(xs: number[], q: number): number {
  const a = xs.filter(Number.isFinite).sort((x, y) => x - y);
  if (a.length === 0) return -Infinity;
  return a[Math.min(a.length - 1, Math.floor(q * a.length))]!;
}

export type Verdict = 'go' | 'stop' | 'silent';

export function createV2(p: Params, pre: number[] = []) {
  const prior = p.priorQ === null ? -Infinity : quantile(pre, p.priorQ) + (p.priorLift ?? 0);
  const warm: number[] = [];
  let bg: number | null = null;
  let bgRaisedAt = 0;
  let runFrom: number | null = null;
  let spoke = false;
  let lastVoiceAt = -Infinity;
  let peak = -Infinity;
  return {
    heard: () => spoke,
    bg: () => bg,
    feed(r: Reading): Verdict {
      const at = r.atMs;
      const db = Number.isFinite(r.db) ? r.db : -120;
      if (at >= p.maxTakeMs) return spoke ? 'stop' : 'silent';
      if (bg === null) {
        if (Number.isFinite(r.db)) warm.push(db);
        if ((at < p.warmMs || warm.length < 2) && at < 1000) return 'go';
        if (warm.length === 0) bg = -120;
        else {
          // The warm-up's loudest — unless it jumped far over the quietest: then the learner already speaks.
          const lo = Math.min(...warm);
          bg = Math.max(...warm.filter((w) => w <= lo + p.warmJump));
        }
        bg = Math.max(bg, prior);
        bgRaisedAt = at;
      }
      const voiced = p.voicingMin === null || r.voicing === null || r.voicing >= p.voicingMin;
      const voice = db >= bg + p.margin && voiced && (!spoke || db >= peak - p.belowPeak);
      if (voice) {
        runFrom ??= at;
        lastVoiceAt = at;
        if (at - runFrom >= p.minSpeechMs) spoke = true;
        if (spoke) peak = Math.max(peak, db);
      } else {
        runFrom = null;
        if (at - lastVoiceAt > p.guardMs) {
          if (db > bg) {
            bg = db;
            bgRaisedAt = at;
          } else if (at - bgRaisedAt > p.holdMs) {
            bg = Math.max(db, bg - (p.decayDbPerS * p.pollMs) / 1000);
          }
        }
      }
      if (spoke && at - lastVoiceAt >= p.silenceAfterMs) return 'stop';
      if (!spoke && at >= p.noSpeechMs) return 'silent';
      return 'go';
    },
  };
}
