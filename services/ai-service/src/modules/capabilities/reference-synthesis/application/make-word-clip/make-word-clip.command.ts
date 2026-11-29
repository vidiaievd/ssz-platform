/**
 * A word spoken alone by a named voice is wanted — by media-service, for a `minimal_pairs` clip
 * (plan 86, step 4z.2) or a pronunciation-trainer reference (plan 95).
 */
export interface WordClipRequest {
  /** The course language (`nb`). */
  language: string;
  /** One word as written. */
  word: string;
  /** One of the bound synthesis model's voices for the language (`nb-NO-FinnNeural`). */
  voice: string;
  /**
   * Measure the clip's toneme against the lexicon's and keep it only when they agree (plan 95 Q4):
   * a trainer must not teach the wrong toneme. Words the lexicon cannot vouch for are refused
   * before synthesis. Off (the `minimal_pairs` clips): the clip is kept on hearing alone.
   */
  checkTone?: boolean;
}

export class MakeWordClipCommand {
  constructor(public readonly request: WordClipRequest) {}
}
