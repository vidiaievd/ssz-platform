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
import { AuditModule } from './infrastructure/audit/audit.module.js';
import { RedisModule } from './infrastructure/cache/redis.module.js';
import { StorageModule } from './infrastructure/storage/storage.module.js';
import { AudioModule } from './infrastructure/audio/audio.module.js';
import { TtsModule } from './infrastructure/tts/tts.module.js';
import { QueuesModule } from './infrastructure/queues/queues.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { AssetsModule } from './modules/assets/assets.module.js';
import { ProcessingModule } from './modules/processing/processing.module.js';
import { MaintenanceModule } from './modules/maintenance/maintenance.module.js';
import { SweepsModule } from './modules/sweeps/sweeps.module.js';
import { PronunciationModule } from './modules/pronunciation/pronunciation.module.js';
import { NarrationModule } from './modules/narration/narration.module.js';
import { UserDataExportModule } from './modules/user-data-export/user-data-export.module.js';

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
    JwtModule,
    PrismaModule,
    RabbitmqModule,
    AuditModule,
    RedisModule,
    StorageModule,
    AudioModule,
    TtsModule,
    QueuesModule,
    CqrsModule,
    HealthModule,
    AssetsModule,
    ProcessingModule,
    MaintenanceModule,
    SweepsModule,
    PronunciationModule,
    NarrationModule,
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
