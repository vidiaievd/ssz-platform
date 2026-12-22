// The broker library pulls an ESM-only dependency jest's CommonJS run cannot load; nothing here connects.
jest.mock('amqp-connection-manager', () => ({ __esModule: true, default: { connect: jest.fn() } }));

import { RecordJobRunCommand } from './application/commands/record-job-run.command.js';
import { RecordJobRunHandler } from './application/commands/record-job-run.handler.js';
import { ListJobRunsHandler } from './application/queries/list-job-runs.handler.js';
import { ListJobRunsQuery } from './application/queries/list-job-runs.query.js';
import { ListJobsHandler } from './application/queries/list-jobs.handler.js';
import {
  decodeRunCursor,
  encodeRunCursor,
  jobsOverview,
  knownJobs,
  parseJobReport,
  type JobRun,
} from './domain/job-run.js';
import { AdminJobsController } from './presentation/controllers/admin-jobs.controller.js';
import { jobServiceOfExchange, JobReportedConsumer } from './presentation/events/job-reported.consumer.js';
import { Result } from '../../shared/kernel/result.js';
import { BadRequestException, NotFoundException } from '@nestjs/common';

const NOW = new Date('2026-12-03T12:00:00Z');
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);

const report = {
  service: 'media',
  job: 'orphan_recordings',
  runId: 'run-1',
  trigger: 'timer',
  mode: 'dry_run',
  startedAt: '2026-12-03T03:00:00.000Z',
  finishedAt: '2026-12-03T03:00:04.000Z',
  outcome: 'ok',
  quiet: false,
  summary: { scanned: 10, deleted: 0, junk: 'x' },
};

function run(over: Partial<JobRun> = {}): JobRun {
  return {
    id: 'id-1',
    service: 'media',
    job: 'orphan_recordings',
    runId: 'r',
    trigger: 'timer',
    mode: null,
    startedAt: minutesAgo(1),
    finishedAt: minutesAgo(1),
    outcome: 'ok',
    quiet: false,
    summary: {},
    error: null,
    ...over,
  };
}

describe('job reports — domain (plan 96, step 17)', () => {
  it('takes a known job of the exchange service, numbers only in the summary', () => {
    expect(parseJobReport('media', report)).toMatchObject({
      service: 'media',
      job: 'orphan_recordings',
      runId: 'run-1',
      mode: 'dry_run',
      quiet: false,
      summary: { scanned: 10, deleted: 0 },
      error: null,
    });
  });

  it('refuses another service, an unknown job, a bad trigger, outcome, mode or date', () => {
    expect(parseJobReport('content', report)).toBeNull();
    expect(parseJobReport('media', { ...report, job: 'orphan_everything' })).toBeNull();
    expect(parseJobReport('media', { ...report, trigger: 'cron' })).toBeNull();
    expect(parseJobReport('media', { ...report, outcome: 'meh' })).toBeNull();
    expect(parseJobReport('media', { ...report, mode: 'maybe' })).toBeNull();
    expect(parseJobReport('media', { ...report, finishedAt: 'later' })).toBeNull();
    expect(parseJobReport('media', { ...report, runId: '' })).toBeNull();
  });

  it('a failed run is never quiet', () => {
    expect(parseJobReport('media', { ...report, outcome: 'failed', quiet: true })?.quiet).toBe(false);
  });

  it('lists every job of the contract, media sweeps included', () => {
    const jobs = knownJobs().map((j) => `${j.service}.${j.job}`);
    expect(jobs).toContain('media.orphan_content');
    expect(jobs).toContain('operations.data_export_cleanup');
    expect(new Set(jobs).size).toBe(jobs.length);
  });

  it('puts silent jobs first, then failed, keeps the contract order inside', () => {
    const items = jobsOverview(
      [
        { service: 'auth', job: 'account_purge', expectedEveryMinutes: 60, lastRun: run(), lastFailure: null, failures7d: 0 },
        {
          service: 'ai',
          job: 'quota_reconcile',
          expectedEveryMinutes: 60,
          lastRun: run({ outcome: 'failed' }),
          lastFailure: null,
          failures7d: 1,
        },
        {
          service: 'media',
          job: 'orphan_content',
          expectedEveryMinutes: 60,
          lastRun: run({ finishedAt: minutesAgo(181) }),
          lastFailure: null,
          failures7d: 0,
        },
        { service: 'content', job: 'content_cleanup', expectedEveryMinutes: 60, lastRun: null, lastFailure: null, failures7d: 0 },
      ],
      NOW,
    );
    expect(items.map((i) => [i.job, i.silent])).toEqual([
      ['orphan_content', true],
      ['content_cleanup', true],
      ['quota_reconcile', false],
      ['account_purge', false],
    ]);
  });

  it('a run within three periods is not silent', () => {
    const [item] = jobsOverview(
      [{ service: 'media', job: 'x', expectedEveryMinutes: 60, lastRun: run({ finishedAt: minutesAgo(179) }), lastFailure: null, failures7d: 0 }],
      NOW,
    );
    expect(item!.silent).toBe(false);
  });

  it('a cursor goes round, a foreign one is refused', () => {
    const at = new Date('2026-12-03T03:00:04.000Z');
    expect(decodeRunCursor(encodeRunCursor(at, 'abc'))).toEqual({ finishedAt: at, id: 'abc' });
    expect(decodeRunCursor('bm9wZQ')).toBeNull();
    expect(decodeRunCursor(Buffer.from('later|x').toString('base64url'))).toBeNull();
  });
});

describe('job reports — application', () => {
  it('records a valid report, refuses a malformed one, tells a repeat', async () => {
    const repo = { record: jest.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false) };
    const handler = new RecordJobRunHandler(repo as never);
    expect(await handler.execute(new RecordJobRunCommand('media', report))).toBe('recorded');
    expect(await handler.execute(new RecordJobRunCommand('media', report))).toBe('duplicate');
    expect(await handler.execute(new RecordJobRunCommand('ai', report))).toBe('malformed');
    expect(repo.record).toHaveBeenCalledTimes(2);
  });

  it('the overview has every known job, a never-seen one silent', async () => {
    // The handler reads the clock itself: pin it to the fixtures' time.
    jest.useFakeTimers({ now: NOW });
    const repo = {
      summaries: jest.fn().mockResolvedValue([
        { service: 'media', job: 'orphan_recordings', lastRun: run(), lastFailure: null, failures: 0 },
        // A job no longer in the contract is left out.
        { service: 'media', job: 'gone_job', lastRun: run({ job: 'gone_job' }), lastFailure: null, failures: 0 },
      ]),
    };
    const overview = await new ListJobsHandler(repo as never).execute();
    expect(overview.items).toHaveLength(knownJobs().length);
    expect(overview.items.find((i) => i.job === 'orphan_recordings')).toMatchObject({ silent: false, failures7d: 0 });
    expect(overview.items.find((i) => i.job === 'gone_job')).toBeUndefined();
    expect(overview.items[0]!.silent).toBe(true);
    jest.useRealTimers();
  });

  it('runs of an unknown job or with a foreign cursor are refused', async () => {
    const repo = { runs: jest.fn().mockResolvedValue({ items: [run()], nextCursor: null }) };
    const handler = new ListJobRunsHandler(repo as never);
    expect((await handler.execute(new ListJobRunsQuery('media', 'nope', 50, null))).error).toBe('UNKNOWN_JOB');
    expect((await handler.execute(new ListJobRunsQuery('media', 'orphan_recordings', 50, '!!'))).error).toBe('INVALID_CURSOR');
    const ok = await handler.execute(new ListJobRunsQuery('media', 'orphan_recordings', 50, null));
    expect(ok.value.items[0]).toMatchObject({ outcome: 'ok', durationMs: 0 });
  });
});

describe('AdminJobsController', () => {
  it('maps the refusals to 404 / 400', async () => {
    const queryBus = { execute: jest.fn() };
    const controller = new AdminJobsController(queryBus as never);
    queryBus.execute.mockResolvedValueOnce(Result.fail('UNKNOWN_JOB'));
    await expect(controller.runs('media', 'x', {})).rejects.toBeInstanceOf(NotFoundException);
    queryBus.execute.mockResolvedValueOnce(Result.fail('INVALID_CURSOR'));
    await expect(controller.runs('media', 'orphan_content', { cursor: 'x' })).rejects.toBeInstanceOf(BadRequestException);
  });
});

function message(body: unknown, exchange: string, redelivered = false) {
  return { content: Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)), fields: { exchange, redelivered } } as never;
}

describe('JobReportedConsumer', () => {
  it('knows only the reporting services by their exchanges', () => {
    expect(jobServiceOfExchange('media.events')).toBe('media');
    expect(jobServiceOfExchange('auth.events')).toBe('auth');
    // user-profile, learning and analytics report no job; operations records its own directly.
    expect(jobServiceOfExchange('profile.events')).toBeNull();
    expect(jobServiceOfExchange('operations.events')).toBeNull();
  });

  it('records under the exchange service, drops the malformed and the unknown, requeues a failure once', async () => {
    const execute = jest.fn();
    const consumer = new JobReportedConsumer({} as never, { execute } as never);
    const channel = { ack: jest.fn(), nack: jest.fn() };

    execute.mockResolvedValueOnce('recorded');
    await consumer.handle(channel, message({ eventId: 'e', payload: report }, 'media.events'));
    expect(execute.mock.calls[0][0]).toMatchObject({ fromService: 'media' });
    expect(channel.ack).toHaveBeenCalledTimes(1);

    execute.mockResolvedValueOnce('duplicate');
    await consumer.handle(channel, message({ eventId: 'e', payload: report }, 'media.events'));
    expect(channel.ack).toHaveBeenCalledTimes(2);

    execute.mockResolvedValueOnce('malformed');
    await consumer.handle(channel, message({ eventId: 'e', payload: {} }, 'media.events'));
    await consumer.handle(channel, message({ eventId: 'e', payload: report }, 'profile.events'));
    await consumer.handle(channel, message('{', 'media.events'));
    expect(channel.nack.mock.calls.map((c) => c[2])).toEqual([false, false, false]);

    execute.mockRejectedValueOnce(new Error('db down'));
    await consumer.handle(channel, message({ eventId: 'e', payload: report }, 'media.events'));
    expect(channel.nack).toHaveBeenLastCalledWith(expect.anything(), false, true);
  });
});
