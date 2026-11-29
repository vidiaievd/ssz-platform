// A self-checked reference word (plan 88, step 6b.3): a cloud voice says the word in a carrier
// sentence, and ai-service checked its toneme against the lexicon before it came here.
//
// Its own kind: made once per word for the whole platform and kept for good — no lesson or
// attempt stands on it, so neither orphan sweep may take it (they list their kinds), and it is
// owned by the platform rather than the author who asked first. READY clips are readable by any
// authenticated user, like lesson media. `entityId` is the clip's key (`referenceClipKey`).
export const REFERENCE_CLIP = 'reference_clip';

/** The owner of what the platform makes for everyone; no account has this id. */
export const PLATFORM_OWNER_ID = '00000000-0000-0000-0000-000000000000';

export function isReferenceClip(entityType: string | null | undefined): boolean {
  return entityType === REFERENCE_CLIP;
}

/** One clip per language and word, whatever its case as written. */
export function referenceClipKey(lang: string, word: string): string {
  return `${lang.toLowerCase()}:${word.trim().toLowerCase()}`;
}

// The pronunciation trainer's reference of a word (plan 95, step 2): the word alone, by a cloud
// voice, toneme-checked by ai-service. Like a reference clip it is the platform's, made once for
// everyone, read by any authenticated user once READY and listed by no orphan sweep; the table
// `word_reference_clips` points at it. `entityId` is its key (`wordReferenceKey`).
export const WORD_REFERENCE_CLIP = 'word_reference_clip';

/** A kind only the platform's synthesis makes: nobody uploads one. */
export function isPlatformClip(entityType: string | null | undefined): boolean {
  return entityType === REFERENCE_CLIP || entityType === WORD_REFERENCE_CLIP;
}

/** The word as it is kept: trimmed, NFC, lower case — one reference whatever its case as written. */
export function normalizeReferenceWord(word: string): string {
  return word.trim().normalize('NFC').toLowerCase();
}

export function wordReferenceKey(lang: string, word: string, voice: string): string {
  return `${lang.toLowerCase()}:${normalizeReferenceWord(word)}:${voice}`;
}
