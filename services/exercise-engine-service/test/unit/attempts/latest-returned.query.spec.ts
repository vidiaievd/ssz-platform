import {
  latestHandInQuery,
  returnedOrNull,
} from '../../../src/modules/attempts/infrastructure/persistence/latest-returned.query.js';

interface Row {
  id: string;
  userId: string;
  exerciseId: string;
  status: string;
  startedAt: Date;
  submittedAt: Date | null;
}

const USER = 'student-1';
const EXERCISE = 'exercise-1';
const at = (hhmm: string) => new Date(`2026-12-09T${hhmm}:00Z`);

function row(id: string, status: string, started: string, submitted: string | null): Row {
  return {
    id,
    userId: USER,
    exerciseId: EXERCISE,
    status,
    startedAt: at(started),
    submittedAt: submitted ? at(submitted) : null,
  };
}

/** What Postgres answers to the query, played over rows in memory: filter, sort, first. */
function run(rows: Row[]): Row | null {
  const { where, orderBy } = latestHandInQuery(USER, EXERCISE);
  const matching = rows.filter(
    (r) => r.userId === where.userId && r.exerciseId === where.exerciseId && r.submittedAt !== null,
  );
  matching.sort((a, b) => {
    for (const key of orderBy) {
      const [field] = Object.keys(key) as Array<'submittedAt' | 'startedAt' | 'id'>;
      const x = a[field] instanceof Date ? (a[field] as Date).getTime() : String(a[field]);
      const y = b[field] instanceof Date ? (b[field] as Date).getTime() : String(b[field]);
      if (x !== y) return x < y ? 1 : -1;
    }
    return 0;
  });
  return returnedOrNull(matching[0] ?? null);
}

describe('latest returned attempt (plan 91, 1.8-141)', () => {
  it('selects the newest hand-in of this learner and exercise, by the hand-in first', () => {
    expect(latestHandInQuery(USER, EXERCISE)).toEqual({
      where: { userId: USER, exerciseId: EXERCISE, submittedAt: { not: null } },
      orderBy: [{ submittedAt: 'desc' }, { startedAt: 'desc' }, { id: 'desc' }],
    });
  });

  it('a returned attempt nothing came after is the one to redo', () => {
    expect(run([row('first', 'RETURNED', '10:00', '10:05')])?.id).toBe('first');
  });

  it('a later attempt still open does not supersede the return — the redo is in progress', () => {
    const rows = [row('first', 'RETURNED', '10:00', '10:05'), row('redo', 'IN_PROGRESS', '11:00', null)];
    expect(run(rows)?.id).toBe('first');
  });

  it('a scored resubmit makes the old return history', () => {
    const rows = [row('first', 'RETURNED', '10:00', '10:05'), row('redo', 'SCORED', '11:00', '11:10')];
    expect(run(rows)).toBeNull();
  });

  it('a resubmit waiting for the teacher makes the old return history too', () => {
    const rows = [
      row('first', 'RETURNED', '10:00', '10:05'),
      row('redo', 'ROUTED_FOR_REVIEW', '11:00', '11:10'),
    ];
    expect(run(rows)).toBeNull();
  });

  it('returned again: the newer return is the one to redo, not the first', () => {
    const rows = [
      row('first', 'RETURNED', '10:00', '10:05'),
      row('second', 'RETURNED', '11:00', '11:10'),
    ];
    expect(run(rows)?.id).toBe('second');
  });

  it('an attempt opened before the return and handed in after it is the later work (1.8-142)', () => {
    // Opened at 10:30 — before the teacher returned "first" — and handed in at 11:10.
    const rows = [
      row('first', 'RETURNED', '10:40', '10:45'),
      row('opened-early', 'ROUTED_FOR_REVIEW', '10:30', '11:10'),
    ];
    expect(run(rows)).toBeNull();
  });

  it('nothing handed in → nothing to redo', () => {
    expect(run([row('open', 'IN_PROGRESS', '10:00', null)])).toBeNull();
    expect(run([])).toBeNull();
  });
});
