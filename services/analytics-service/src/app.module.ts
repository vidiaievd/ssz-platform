import { Module, RequestMethod } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { LoggerModule } from 'nestjs-pino';
import type { AppConfig } from './config/configuration.js';
import { AppConfigModule } from './config/app-config.module.js';
import { PrismaModule } from './infrastructure/database/prisma.module.js';
import { JwtModule } from './infrastructure/auth/jwt.module.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { HealthModule } from './modules/health/health.module.js';
import { EventArchiveModule } from './modules/event-archive/event-archive.module.js';
import { ProjectionsModule } from './modules/projections/projections.module.js';
import { MetricsModule } from './modules/metrics/metrics.module.js';
import { SchoolAnalyticsModule } from './modules/school-analytics/school-analytics.module.js';
import { GroupAnalyticsModule } from './modules/group-analytics/group-analytics.module.js';
import { StudentAnalyticsModule } from './modules/student-analytics/student-analytics.module.js';
import { CourseAnalyticsModule } from './modules/course-analytics/course-analytics.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AiUsageModule } from './modules/ai-usage/ai-usage.module.js';
import { GrammarAtomsModule } from './modules/grammar-atoms/grammar-atoms.module.js';
import { WeakRulesModule } from './modules/weak-rules/weak-rules.module.js';
import { ReviewTermsModule } from './modules/review-terms/review-terms.module.js';
import { UserErasureModule } from './modules/user-erasure/user-erasure.module.js';
import { UserDataExportModule } from './modules/user-data-export/user-data-export.module.js';
import { AdminAuditModule } from './modules/admin-audit/admin-audit.module.js';

@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) => {
        const isDev = config.get<AppConfig['app']>('app')?.nodeEnv !== 'production';
        const level = config.get<AppConfig['app']>('app')?.logLevel ?? 'debug';
        return {
          // Nest 11 / path-to-regexp 8 rejects the library's default '*' route.
          forRoutes: [{ path: '*path', method: RequestMethod.ALL }],
          pinoHttp: {
            transport: isDev
              ? { target: 'pino-pretty', options: { colorize: true, singleLine: false } }
              : undefined,
            level,
            redact: ['req.headers.authorization'],
          },
        };
      },
    }),
    CqrsModule,
    PrismaModule,
    JwtModule,
    HealthModule,
    EventArchiveModule,
    ProjectionsModule,
    MetricsModule,
    SchoolAnalyticsModule,
    GroupAnalyticsModule,
    StudentAnalyticsModule,
    CourseAnalyticsModule,
    AuditModule,
    AiUsageModule,
    GrammarAtomsModule,
    WeakRulesModule,
    ReviewTermsModule,
    UserErasureModule,
    UserDataExportModule,
    AdminAuditModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
