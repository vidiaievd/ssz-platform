import { Module, RequestMethod } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { APP_GUARD } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { AppConfigModule } from './config/app-config.module.js';
import { PrismaModule } from './infrastructure/database/prisma.module.js';
import { JwtModule } from './infrastructure/auth/jwt.module.js';
import { MessagingModule } from './infrastructure/messaging/messaging.module.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { HealthModule } from './modules/health/health.module.js';
import { DataExportModule } from './modules/data-export/data-export.module.js';
import { ErasureLedgerModule } from './modules/erasure-ledger/erasure-ledger.module.js';
import { JobRunsModule } from './modules/job-runs/job-runs.module.js';

@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRoot({
      // Nest 11 / path-to-regexp 8 rejects the library's default '*' route.
      forRoutes: [{ path: '*path', method: RequestMethod.ALL }],
      pinoHttp: {
        level: process.env['NODE_ENV'] === 'production' ? 'info' : 'debug',
        // Never write a caller's credentials to the log.
        redact: [
          'req.headers.authorization',
          'req.headers.cookie',
          'req.headers["x-internal-token"]',
          'req.headers["x-service-token"]',
        ],
      },
    }),
    CqrsModule.forRoot(),
    PrismaModule,
    JwtModule,
    MessagingModule,
    HealthModule,
    DataExportModule,
    ErasureLedgerModule,
    JobRunsModule,
  ],
  providers: [
    // Every route needs a token unless marked @Public().
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
