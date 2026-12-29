import { Module, RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { CqrsModule } from '@nestjs/cqrs';
import { LoggerModule } from 'nestjs-pino';
import type { AppConfig } from './config/configuration.js';
import { AppConfigModule } from './config/app-config.module.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { JwtModule } from './infrastructure/auth/jwt.module.js';
import { PrismaModule } from './infrastructure/database/prisma.module.js';
import { RabbitmqModule } from './infrastructure/messaging/rabbitmq.module.js';
import { RedisModule } from './infrastructure/cache/redis.module.js';
import { HttpClientsModule } from './infrastructure/http/http.module.js';
import { ValidationModule } from './infrastructure/validation/validation.module.js';
import { FeedbackModule } from './infrastructure/feedback/feedback.module.js';
import { AttemptsModule } from './modules/attempts/attempts.module.js';
import { ProbesModule } from './modules/probes/probes.module.js';
import { AiDraftsModule } from './modules/ai-drafts/ai-drafts.module.js';
import { SoundSessionsModule } from './modules/sound-sessions/sound-sessions.module.js';
import { WordChecksModule } from './modules/word-checks/word-checks.module.js';
import { PronunciationTrainerModule } from './modules/pronunciation-trainer/pronunciation-trainer.module.js';
import { EventsModule } from './modules/events/events.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { UserDataExportModule } from './modules/user-data-export/user-data-export.module.js';

@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig>) => {
        const isDev = config.get<AppConfig['app']>('app')?.nodeEnv !== 'production';
        const level = config.get<AppConfig['app']>('app')?.logLevel ?? 'info';

        return {
          // Nest 11 / path-to-regexp 8 rejects the library's default '*' route.
          forRoutes: [{ path: '*path', method: RequestMethod.ALL }],
          pinoHttp: {
            transport: isDev
              ? { target: 'pino-pretty', options: { colorize: true, singleLine: false } }
              : undefined,
            level,
            redact: ['req.headers.authorization', 'req.headers["x-internal-token"]'],
          },
        };
      },
    }),
    JwtModule,
    PrismaModule,
    RabbitmqModule,
    RedisModule,
    HttpClientsModule,
    ValidationModule,
    FeedbackModule,
    CqrsModule.forRoot(),
    AttemptsModule,
    ProbesModule,
    AiDraftsModule,
    SoundSessionsModule,
    PronunciationTrainerModule,
    WordChecksModule,
    EventsModule,
    HealthModule,
    UserDataExportModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class AppModule {}
