import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { GetFreeLessonCountsQuery } from './get-free-lesson-counts.query.js';
import {
  COURSE_FREE_LESSON_READER,
  type ICourseFreeLessonReader,
} from '../../ports/course-free-lesson-reader.port.js';

/**
 * The free lessons of the courses a catalogue page is about to return (plan 91, OQ-153 (б)).
 * Asked after the courses are read, so it counts only courses the caller may already see.
 */
@QueryHandler(GetFreeLessonCountsQuery)
export class GetFreeLessonCountsHandler implements IQueryHandler<
  GetFreeLessonCountsQuery,
  Map<string, number>
> {
  constructor(
    @Inject(COURSE_FREE_LESSON_READER) private readonly reader: ICourseFreeLessonReader,
  ) {}

  execute(query: GetFreeLessonCountsQuery): Promise<Map<string, number>> {
    if (query.courses.length === 0) return Promise.resolve(new Map());
    return this.reader.forCourses(query.courses);
  }
}
