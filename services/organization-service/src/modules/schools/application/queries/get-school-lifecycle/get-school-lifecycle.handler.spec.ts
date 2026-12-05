import { describe, expect, it, jest } from '@jest/globals';
import { GetSchoolLifecycleHandler } from './get-school-lifecycle.handler.js';
import { GetSchoolLifecycleQuery } from './get-school-lifecycle.query.js';
import { SchoolNotFoundException } from '../../../domain/exceptions/school-not-found.exception.js';
import type { ISchoolRepository } from '../../../domain/repositories/school.repository.interface.js';

const SCHOOL_ID = '11111111-1111-4111-8111-111111111111';

function handlerWith(lifecycle: unknown) {
  const schools = { findLifecycle: jest.fn(async (_id: string) => lifecycle) };
  return { handler: new GetSchoolLifecycleHandler(schools as unknown as ISchoolRepository), schools };
}

describe('GetSchoolLifecycleHandler', () => {
  it('answers the status and both dates of a suspended school', async () => {
    const closesAt = new Date('2027-01-05T00:00:00Z');
    const { handler, schools } = handlerWith({ status: 'suspended', closesAt, purgeAt: null });

    await expect(handler.execute(new GetSchoolLifecycleQuery(SCHOOL_ID))).resolves.toEqual({
      schoolId: SCHOOL_ID,
      status: 'suspended',
      closesAt,
      purgeAt: null,
    });
    expect(schools.findLifecycle).toHaveBeenCalledWith(SCHOOL_ID);
  });

  it('answers a purged school too (the tombstone still says what happened)', async () => {
    const { handler } = handlerWith({ status: 'purged', closesAt: null, purgeAt: null });
    await expect(handler.execute(new GetSchoolLifecycleQuery(SCHOOL_ID))).resolves.toMatchObject({ status: 'purged' });
  });

  it('is 404 for an unknown school', async () => {
    const { handler } = handlerWith(null);
    await expect(handler.execute(new GetSchoolLifecycleQuery(SCHOOL_ID))).rejects.toBeInstanceOf(SchoolNotFoundException);
  });
});
