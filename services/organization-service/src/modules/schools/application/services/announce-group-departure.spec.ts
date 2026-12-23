import { jest } from '@jest/globals';
import { announceGroupDeparture } from './announce-group-departure.js';

/** Plan 91, 1.8-195: leaving a group takes back only what no other group teaches. */
describe('announceGroupDeparture', () => {
  const group = {
    id: 'g-1',
    schoolId: 's-1',
    courseId: 'main',
    materials: [{ courseId: 'extra' }, { courseId: 'shared' }],
  };

  const announced = async (stillTaught: string[]) => {
    const publish = jest.fn<(e: unknown) => Promise<void>>();
    const findTaughtCourses = jest
      .fn<(schoolId: string | null, userIds: string[]) => Promise<Map<string, string[]>>>()
      .mockResolvedValue(new Map([['u-1', stillTaught]]));
    await announceGroupDeparture({ publish } as never, { findTaughtCourses } as never, group, 'u-1');
    // Asked across schools: one grant serves the course whoever teaches it.
    expect(findTaughtCourses).toHaveBeenCalledWith(null, ['u-1']);
    return publish.mock.calls.map(([e]) => e);
  };

  it('takes back the main course and the materials nobody else teaches', async () => {
    expect(await announced(['shared'])).toMatchObject([
      { eventType: 'school.group.member.removed', courseId: 'main' },
      { eventType: 'school.group.material.removed', courseId: 'extra' },
    ]);
  });

  it('still says the membership ended when every course is taught elsewhere', async () => {
    expect(await announced(['main', 'extra', 'shared'])).toMatchObject([
      { eventType: 'school.group.member.removed', courseId: null },
    ]);
  });
});
