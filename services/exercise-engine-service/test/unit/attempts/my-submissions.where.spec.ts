import {
  mySubmissionsPageWhere,
  mySubmissionsWhere,
} from '../../../src/modules/attempts/infrastructure/persistence/my-submissions.where.js';

const USER = 'student-1';
const SELF = { status: 'NO_REVIEWER', ephemeral: false };
const DELIVERED = {
  status: 'SCORED',
  OR: [{ reviewedByUserId: { not: null } }, { reviewedAt: { not: null } }],
};

describe('mySubmissionsWhere (plan 96, step 7)', () => {
  it('self: handed-in work nobody reviews, never a probe', () => {
    expect(mySubmissionsWhere(USER, 'self')).toEqual({
      userId: USER,
      submittedAt: { not: null },
      ...SELF,
    });
  });

  it('all: the three reviewed buckets and self, nothing machine-scored', () => {
    const where = mySubmissionsWhere(USER, 'all') as { OR: unknown[] };
    expect(where.OR).toEqual([
      { status: 'ROUTED_FOR_REVIEW' },
      { status: 'RETURNED' },
      DELIVERED,
      SELF,
    ]);
    // A bare SCORED (a machine score) is never a bucket of its own.
    expect(where.OR).not.toContainEqual({ status: 'SCORED' });
  });

  it('approved stays a verdict only, without self-closed work', () => {
    expect(mySubmissionsWhere(USER, 'approved')).toEqual({
      userId: USER,
      submittedAt: { not: null },
      ...DELIVERED,
    });
  });
});

describe('mySubmissionsPageWhere', () => {
  const after = { submittedAt: new Date('2026-12-01T10:00:00Z'), id: 'att-5' };
  const keyset = {
    OR: [
      { submittedAt: { lt: after.submittedAt } },
      { submittedAt: after.submittedAt, id: { lt: after.id } },
    ],
  };

  it('first page is the bucket itself', () => {
    expect(mySubmissionsPageWhere(USER, 'self', null)).toEqual(mySubmissionsWhere(USER, 'self'));
  });

  it('all + cursor keeps both ORs — the bucket’s and the keyset’s', () => {
    expect(mySubmissionsPageWhere(USER, 'all', after)).toEqual({
      AND: [mySubmissionsWhere(USER, 'all'), keyset],
    });
  });

  it('self + cursor pages strictly after the last row', () => {
    expect(mySubmissionsPageWhere(USER, 'self', after)).toEqual({
      AND: [mySubmissionsWhere(USER, 'self'), keyset],
    });
  });
});
