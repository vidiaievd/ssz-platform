export const WORD_HEARING = Symbol('IWordHearing');

/**
 * A second hearing of a take (plan 91, 1.8-151, OQ-151): the local NB-Whisper sidecar writes down
 * what it hears, unprimed by any reference text. Free — no provider, no ledger row — so it is not a
 * gateway call, like the pitch tracker and the tagger in the same sidecar. Whether the word asked
 * for is among the words is decided by the caller (`heardWord`).
 */
export interface IWordHearing {
  /**
   * The lexical words heard in `wav` (16 kHz mono PCM), in order. Throws when the recogniser cannot
   * answer (down, timed out, a language it has no code for).
   */
  hear(wav: Buffer, language: string): Promise<string[]>;
}
