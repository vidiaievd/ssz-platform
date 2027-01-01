export enum LessonKind {
  TEXT = 'text',
  VIDEO = 'video',
  AUDIO = 'audio',
  LIVE = 'live',
  /**
   * An explanation in the learner's language: how the course works, what the day's steps are for.
   * Its body is read like a text's, but it is not material to study — no narration, no
   * pronunciation layer, no exercises of its own; clients close it with «Next».
   */
  GUIDE = 'guide',
  /**
   * A conversation to understand by ear (plan 107): each line is played on its own, its translation
   * opens on demand and the lesson's words are underlined. Not a reading exercise — no pronunciation
   * layer and no post-reading stages.
   */
  DIALOGUE = 'dialogue',
}

/** The kinds whose body is prose split into paragraphs. */
export const isProseKind = (kind: LessonKind): boolean =>
  kind === LessonKind.TEXT || kind === LessonKind.GUIDE || kind === LessonKind.DIALOGUE;
