import { Module, RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { AppController } from './app.controller.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { AppConfigModule } from './config/app-config.module.js';
import type { Env } from './config/configuration.js';
import { AuthModule } from './infrastructure/auth/auth.module.js';
import { PrismaModule } from './infrastructure/database/prisma.module.js';
import { RabbitMqModule } from './infrastructure/messaging/rabbitmq.module.js';
import { EventsModule } from './modules/events/events.module.js';
import { ProfilesModule } from './modules/profiles/profiles.module.js';
import { StudentsModule } from './modules/students/students.module.js';
import { TutorsModule } from './modules/tutors/tutors.module.js';
import { TeachingModule } from './modules/teaching/teaching.module.js';
import { PlacementModule } from './modules/placement/placement.module.js';
import { UserDataExportModule } from './modules/user-data-export/user-data-export.module.js';

@Module({
  imports: [
    AppConfigModule,
    AuthModule,
    PrismaModule,
    RabbitMqModule,
    StudentsModule,
    TutorsModule,
    TeachingModule,
    ProfilesModule,
    PlacementModule,
    EventsModule,
    UserDataExportModule,
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env>) => {
        const isDev = config.get('NODE_ENV') !== 'production';
        return {
          // Nest 11 / path-to-regexp 8 rejects the library's default '*' route.
          forRoutes: [{ path: '*path', method: RequestMethod.ALL }],
          pinoHttp: {
            transport: isDev
              ? {
                  target: 'pino-pretty',
                  options: { colorize: true, singleLine: false },
                }
              : undefined,
            level: isDev ? 'debug' : 'info',
            redact: ['req.headers.authorization'],
          },
        };
      },
    }),
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
