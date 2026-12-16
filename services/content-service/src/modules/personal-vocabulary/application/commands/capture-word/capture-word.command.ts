import type { EntryContext } from '../../../domain/entities/personal-vocabulary-entry.entity.js';

export class CaptureWordCommand {
  constructor(
    public readonly userId: string,
    /** Language of the text the word was selected in. */
    public readonly targetLanguage: string,
    /** The student's language — what a translation is written in and looked up by. */
    public readonly translationLanguage: string,
    public readonly surfaceForm: string,
    /** The student's own translation; null when they leave the field empty. */
    public readonly translation: string | null,
    public readonly context: EntryContext | null,
    /**
     * The catalogue item the student added — a word of a course list or of a text's
     * glossary. Taken as it is, phrases included; null for a word selected in a text.
     */
    public readonly vocabularyItemId: string | null = null,
  ) {}
}
