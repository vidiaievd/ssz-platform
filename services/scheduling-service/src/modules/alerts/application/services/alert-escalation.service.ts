import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../../../infrastructure/database/prisma.service.js';
import { SchedulingEventPublisherService } from '../../../../infrastructure/messaging/scheduling-event-publisher.service.js';
import {
  OPS_JOB_REPORTER,
  type IOpsJobReporter,
} from '../../../../shared/application/ports/ops-job-reporter.port.js';
import { SCHEDULING_EVENT_TYPES } from '@ssz/contracts';

const HOUR_MS = 60 * 60 * 1000;

/** How long a raised alert of each kind may stay unanswered before it is escalated (once). */
const ESCALATE_AFTER_MS = { overload: 24 * HOUR_MS, vacancy: 48 * HOUR_MS } as const;

export interface AlertEscalationRun {
  escalated: number;
  uncoveredRaised: number;
  failed: number;
}

/**
 * The hourly alert pass: stale overload / vacancy alerts are escalated, lessons of the next 24 h still
 * without a substitute raise an `uncovered` alert. One pass, reported as `scheduling.alert_escalation`
 * (plan 96, step 17). An alert is escalated once (`escalated_at`) — before, every hourly pass sent the same
 * stale alert again.
 */
@Injectable()
export class AlertEscalationService {
  private readonly logger = new Logger(AlertEscalationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly publisher: SchedulingEventPublisherService,
    @Inject(OPS_JOB_REPORTER) private readonly reporter: IOpsJobReporter,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async run(): Promise<AlertEscalationRun | null> {
    const startedAt = new Date();
    try {
      const overload = await this.escalateStale('overload', startedAt);
      const vacancy = await this.escalateStale('vacancy', startedAt);
      const uncovered = await this.checkUncoveredLessons(startedAt);
      const result: AlertEscalationRun = {
        escalated: overload.escalated + vacancy.escalated,
        uncoveredRaised: uncovered.raised,
        failed: overload.failed + vacancy.failed + uncovered.failed,
      };
      await this.reporter.report('alert_escalation', {
        startedAt,
        quiet: result.escalated + result.uncoveredRaised + result.failed === 0,
        outcome: result.failed > 0 ? 'failed' : 'ok',
        error: result.failed > 0 ? `${result.failed} alert(s) not handled` : undefined,
        summary: { ...result },
      });
      return result;
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      this.logger.error(`Alert pass failed: ${error}`);
      await this.reporter.report('alert_escalation', { startedAt, quiet: false, outcome: 'failed', error });
      return null;
    }
  }

  async escalateStale(kind: 'overload' | 'vacancy', now: Date): Promise<{ escalated: number; failed: number }> {
    const alerts = await this.prisma.alert.findMany({
      where: {
        kind,
        status: 'raised',
        escalatedAt: null,
        occurredAt: { lt: new Date(now.getTime() - ESCALATE_AFTER_MS[kind]) },
      },
    });

    let escalated = 0;
    let failed = 0;
    for (const alert of alerts) {
      try {
        await this.publisher.publish(SCHEDULING_EVENT_TYPES.ALERT_RAISED, {
          alertId: alert.id,
          schoolId: alert.schoolId,
          kind: alert.kind,
          severity: 'danger',
          entityType: alert.entityType,
          entityId: alert.entityId,
          escalated: true,
          occurredAt: alert.occurredAt.toISOString(),
        });
        // After the event: the failure mode is one repeat, never a lost escalation.
        await this.prisma.alert.update({ where: { id: alert.id }, data: { escalatedAt: now } });
        escalated += 1;
        this.logger.log(`Escalated ${kind} alert ${alert.id}`);
      } catch (err) {
        failed += 1;
        this.logger.error(`Failed to escalate alert ${alert.id}: ${String(err)}`);
      }
    }
    return { escalated, failed };
  }

  async checkUncoveredLessons(now: Date): Promise<{ raised: number; failed: number }> {
    const horizon = new Date(now.getTime() + 24 * HOUR_MS);

    // Find lessons within next 24h that still have open substitute requests
    const requests = await this.prisma.substituteRequest.findMany({
      where: {
        status: 'open',
        lesson: { date: { gte: now, lte: horizon } },
      },
      include: { lesson: true },
    });

    let raised = 0;
    let failed = 0;
    for (const req of requests) {
      try {
        const existingAlert = await this.prisma.alert.findFirst({
          where: {
            schoolId: req.schoolId,
            kind: 'uncovered',
            entityType: 'lesson',
            entityId: req.lessonId,
            status: { not: 'resolved' },
          },
        });

        if (!existingAlert) {
          const alert = await this.prisma.alert.create({
            data: {
              schoolId: req.schoolId,
              kind: 'uncovered',
              severity: 'danger',
              entityType: 'lesson',
              entityId: req.lessonId,
              payload: { requestId: req.id, lessonDate: req.lesson.date.toISOString() },
              status: 'raised',
              occurredAt: now,
            },
          });

          await this.publisher.publish(SCHEDULING_EVENT_TYPES.ALERT_RAISED, {
            alertId: alert.id,
            schoolId: alert.schoolId,
            kind: alert.kind,
            severity: 'danger',
            entityType: 'lesson',
            entityId: req.lessonId,
            occurredAt: now.toISOString(),
          });
          raised += 1;
        }
      } catch (err) {
        failed += 1;
        this.logger.error(`Uncovered-lesson check failed for request ${req.id}: ${String(err)}`);
      }
    }
    return { raised, failed };
  }
}
