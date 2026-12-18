import { GetFreeLessonCountsHandler } from './get-free-lesson-counts.handler.js';
import { GetFreeLessonCountsQuery } from './get-free-lesson-counts.query.js';
import type { ICourseFreeLessonReader } from '../../ports/course-free-lesson-reader.port.js';

describe('GetFreeLessonCountsHandler', () => {
  it('asks the reader once for every course of the page', async () => {
    const counts = new Map([
      ['c1', 3],
      ['c2', 0],
    ]);
    const forCourses = jest.fn().mockResolvedValue(counts);
    const reader: ICourseFreeLessonReader = { forCourses };
    const courses = [
      { courseId: 'c1', publishedVersionId: 'v1' },
      { courseId: 'c2', publishedVersionId: 'v2' },
    ];

    const result = await new GetFreeLessonCountsHandler(reader).execute(
      new GetFreeLessonCountsQuery(courses),
    );

    expect(forCourses).toHaveBeenCalledTimes(1);
    expect(forCourses).toHaveBeenCalledWith(courses);
    expect(result).toBe(counts);
  });

  it('does not touch the database for a page without published courses', async () => {
    const forCourses = jest.fn();

    const result = await new GetFreeLessonCountsHandler({ forCourses }).execute(
      new GetFreeLessonCountsQuery([]),
    );

    expect(forCourses).not.toHaveBeenCalled();
    expect(result.size).toBe(0);
  });
});
