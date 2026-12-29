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
}

/** The kinds whose body is prose split into paragraphs. */
export const isProseKind = (kind: LessonKind): boolean =>
  kind === LessonKind.TEXT || kind === LessonKind.GUIDE;
