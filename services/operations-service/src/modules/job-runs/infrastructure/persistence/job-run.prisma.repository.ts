import { Injectable } from '@nestjs/common';
import type { OpsJobService } from '@ssz/contracts';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { encodeRunCursor, type JobRun, type NewJobRun } from '../../domain/job-run.js';
import type { IJobRunRepository, JobRunPage } from '../../domain/job-run.repository.js';

interface JobRunRow {
  id: string;
  service: string;
  job: string;
  runId: string;
  trigger: string;
  mode: string | null;
  startedAt: Date;
  finishedAt: Date;
  outcome: string;
  quiet: boolean;
  summary: unknown;
  error: string | null;
}

/** Raw rows use the table's column names. */
interface RawJobRunRow {
  id: string;
  service: string;
  job: string;
  run_id: string;
  trigger: string;
  mode: string | null;
  started_at: Date;
  finished_at: Date;
  outcome: string;
  quiet: boolean;
  summary: unknown;
  error: string | null;
}

export function toJobRun(row: JobRunRow): JobRun {
  return {
    id: row.id,
    service: row.service as OpsJobService,
    job: row.job,
    runId: row.runId,
    trigger: row.trigger as JobRun['trigger'],
    mode: (row.mode as JobRun['mode']) ?? null,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    outcome: row.outcome as JobRun['outcome'],
    quiet: row.quiet,
    summary: (row.summary as Record<string, number>) ?? {},
    error: row.error,
  };
}

function fromRaw(row: RawJobRunRow): JobRun {
  return toJobRun({
    id: row.id,
    service: row.service,
    job: row.job,
    runId: row.run_id,
    trigger: row.trigger,
    mode: row.mode,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    outcome: row.outcome,
    quiet: row.quiet,
    summary: row.summary,
    error: row.error,
  });
}

@Injectable()
export class JobRunPrismaRepository implements IJobRunRepository {
  constructor(private readonly prisma: PrismaService) {}

  async record(run: NewJobRun): Promise<boolean> {
    const { count } = await this.prisma.jobRun.createMany({
      data: [{ ...run, mode: run.mode ?? null, summary: run.summary }],
      skipDuplicates: true,
    });
    return count > 0;
  }

  async summaries(failuresSince: Date) {
    const [latest, failed, counts] = await Promise.all([
      this.prisma.$queryRaw<RawJobRunRow[]>`
        SELECT DISTINCT ON (service, job) *
        FROM job_runs
        ORDER BY service, job, finished_at DESC, id DESC`,
      this.prisma.$queryRaw<RawJobRunRow[]>`
        SELECT DISTINCT ON (service, job) *
        FROM job_runs
        WHERE outcome = 'failed'
        ORDER BY service, job, finished_at DESC, id DESC`,
      this.prisma.jobRun.groupBy({
        by: ['service', 'job'],
        where: { outcome: 'failed', finishedAt: { gte: failuresSince } },
        _count: { _all: true },
      }),
    ]);
    const key = (service: string, job: string) => `${service}\u0000${job}`;
    const lastFailure = new Map(failed.map((r) => [key(r.service, r.job), fromRaw(r)]));
    const failures = new Map(counts.map((c) => [key(c.service, c.job), c._count._all]));
    return latest.map((r) => ({
      service: r.service,
      job: r.job,
      lastRun: fromRaw(r),
      lastFailure: lastFailure.get(key(r.service, r.job)) ?? null,
      failures: failures.get(key(r.service, r.job)) ?? 0,
    }));
  }

  async runs(
    service: OpsJobService,
    job: string,
    limit: number,
    cursor: { finishedAt: Date; id: string } | null,
  ): Promise<JobRunPage> {
    const rows = await this.prisma.jobRun.findMany({
      where: {
        service,
        job,
        ...(cursor
          ? {
              OR: [
                { finishedAt: { lt: cursor.finishedAt } },
                { finishedAt: cursor.finishedAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ finishedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const items = rows.slice(0, limit).map(toJobRun);
    const last = items[items.length - 1];
    return {
      items,
      nextCursor: rows.length > limit && last ? encodeRunCursor(last.finishedAt, last.id) : null,
    };
  }

  async deleteFinishedBefore(before: Date): Promise<number> {
    const { count } = await this.prisma.jobRun.deleteMany({ where: { finishedAt: { lt: before } } });
    return count;
  }
}
