import { Injectable } from '@nestjs/common';
import { isFunctionWord } from '../domain/weak-sounds.js';
import { PassageVariants } from './passage-variants.js';

/** A word of a passage as the pronunciation trainer lists it (plan 95, step 4). */
export interface TrainerPassageWord {
  /** As the review names it: lower case, punctuation off (`lexicalWords`). */
  text: string;
  /**
   * A function word by its tag in this passage, else by the lexicon (§0.8 (5) of plan 88) — its
   * full and reduced form are both right, so the trainer leaves it out (plan 95 Q2).
   */
  functionWord: boolean;
}

/**
 * The words of a passage with what tells a function word, by the same tagger and lexicon the
 * review of a reading stands on (`PassageVariants`): the engine has neither and must not guess
 * differently. Throws when the lexicon cannot be read; an absent tagger leaves the lexicon's say.
 */
@Injectable()
export class PassageWords {
  constructor(private readonly passages: PassageVariants) {}

  async of(language: string, text: string): Promise<TrainerPassageWord[]> {
    const words = await this.passages.of(language, text);
    return words.map((w) => ({ text: w.text, functionWord: isFunctionWord(w.upos, w.variants) }));
  }
}
