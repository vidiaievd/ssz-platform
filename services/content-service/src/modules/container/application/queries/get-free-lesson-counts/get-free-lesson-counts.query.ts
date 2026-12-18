import type { PublishedCourseRef } from '../../ports/course-free-lesson-reader.port.js';

export class GetFreeLessonCountsQuery {
  constructor(public readonly courses: readonly PublishedCourseRef[]) {}
}
