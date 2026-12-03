/**
 * Listening on a lesson's narration, for the course seeds (plan 91, step 1a.6).
 *
 * Seed data names the lesson a listening task borrows by its key (`audio.lessonKey`), because
 * the data files do not know the seed's uuid v5 ids. `resolveLessonAudio` turns it into the
 * `lessonRef` the kernel reads (plan 56 §3.8) and writes the transcript the `transcriptWhen`
 * policy shows: the narration script of the lesson body — exactly what the synthesizer reads.
 *
 * `keepNarration` is the other half: the narration batch (plan 74) appends `[audio:<id>]` to the
 * stored body, the files never hold it, and a seed that writes the file's body over the stored one
 * cuts the recording off the lesson and off every task that borrows it.
 */
import { toNarrationScript } from '@ssz/shared-kernel/narration';

/** Same token grammar as `lesson-narration-token.ts` and `MarkdownMediaParserService`. */
const AUDIO_TOKEN = /\[audio:[a-zA-Z0-9_-]+(?:\s+"[^"]*")?\]/;

/** The file's body, with the stored body's narration token carried over when the file has none. */
export function keepNarration(fileBody: string, storedBody: string | null): string {
  if (storedBody === null || AUDIO_TOKEN.test(fileBody)) return fileBody;
  const token = AUDIO_TOKEN.exec(storedBody)?.[0];
  return token === undefined ? fileBody : `${fileBody.trimEnd()}\n\n${token}\n`;
}

/** What the seed knows about the lesson behind a key. */
export interface LessonForAudio {
  lessonId: string;
  variantId: string;
  /** The lesson body as the seed writes it (no narration token needed). */
  body: string;
}

/** A list item, quoted or not: the quote prefix, then the item's text (the kernel's grammar). */
const LIST_LINE = /^([ \t]*(?:>[ \t]?)*)[ \t]*(?:[-*+]|\d+[.)])[ \t]+(.*)$/;

/**
 * Every list item a paragraph of its own, marked `•`. The narration reads a list as sentences
 * of one paragraph, which is right for the ear but printed a job ad's requirements as one run-on
 * line (plan 91, 1.8-63). A blank line (quoted inside a quote) before the item ends the
 * paragraph; an indented continuation still joins its item. Only the transcript sees this —
 * the narration and its hash are built from the body as written.
 */
function listItemsApart(body: string): string {
  return body
    .split(/\r?\n/)
    .map((line) => {
      const item = LIST_LINE.exec(line);
      return item ? `${item[1]!.trimEnd()}\n${item[1]}• ${item[2]}` : line;
    })
    .join('\n');
}

/**
 * One line per segment; a turn under its speaker's name (the synthesizer does not say it); a
 * list item on its own line.
 */
export function narrationTranscript(body: string, lang: string): string {
  return toNarrationScript(listItemsApart(body), lang)
    .segments.map((seg) => (seg.speaker ? `${seg.speaker}: ${seg.text}` : seg.text))
    .join('\n');
}

/**
 * The exercise content with `audio.lessonKey` resolved. Content without a lesson-sourced audio
 * block comes back as it is; an unknown key throws, so a typo fails the seed instead of shipping
 * a task with nothing to play.
 */
export function resolveLessonAudio<T>(
  content: T,
  lang: string,
  lessonOf: (key: string) => LessonForAudio | undefined,
): T {
  const doc = content as Record<string, unknown>;
  const audio = doc['audio'] as Record<string, unknown> | undefined;
  if (audio === undefined || audio['source'] !== 'lesson' || typeof audio['lessonKey'] !== 'string') {
    return content;
  }
  const { lessonKey, ...rest } = audio as Record<string, unknown> & { lessonKey: string };
  const lesson = lessonOf(lessonKey);
  if (lesson === undefined) throw new Error(`audio.lessonKey ${lessonKey}: no such lesson`);
  return {
    ...doc,
    audio: {
      ...rest,
      lessonRef: { lessonId: lesson.lessonId, variant: lesson.variantId },
      transcript: narrationTranscript(lesson.body, lang),
    },
  } as T;
}
