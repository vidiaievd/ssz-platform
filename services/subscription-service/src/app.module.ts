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
import { PlansModule } from './modules/plans/plans.module.js';
import { AccountsModule } from './modules/accounts/accounts.module.js';
import { EntitlementsModule } from './modules/entitlements/entitlements.module.js';
import { UserDataExportModule } from './modules/user-data-export/user-data-export.module.js';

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
    PlansModule,
    AccountsModule,
    EntitlementsModule,
    UserDataExportModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
