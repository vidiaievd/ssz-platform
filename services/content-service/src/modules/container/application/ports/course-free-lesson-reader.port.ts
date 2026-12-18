export const COURSE_FREE_LESSON_READER = Symbol('COURSE_FREE_LESSON_READER');

/** A course whose published version is to be counted. */
export interface PublishedCourseRef {
  courseId: string;
  publishedVersionId: string;
}

/**
 * How many lessons of a course a visitor may open without paying — the number a catalogue card
 * prints as «N lessons free» (plan 91, phase 6, OQ-153 (б)).
 *
 * A lesson is a module placed on the course's published version (a course holds modules only,
 * OQ-6). It counts when the module is `public_free`, published, neither deleted nor archived.
 * Read for a whole catalogue page at once.
 */
export interface ICourseFreeLessonReader {
  /** Every requested course is a key; a course without free lessons maps to 0. */
  forCourses(courses: readonly PublishedCourseRef[]): Promise<Map<string, number>>;
}
