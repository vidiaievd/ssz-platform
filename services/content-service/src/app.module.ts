import { Module, RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { CqrsModule } from '@nestjs/cqrs';
import { ScheduleModule } from '@nestjs/schedule';
import { LoggerModule } from 'nestjs-pino';
import type { AppConfig } from './config/configuration.js';
import { AppConfigModule } from './config/app-config.module.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { JwtModule } from './infrastructure/auth/jwt.module.js';
import { PrismaModule } from './infrastructure/database/prisma.module.js';
import { AuditModule } from './infrastructure/audit/audit.module.js';
import { RabbitmqModule } from './infrastructure/messaging/rabbitmq.module.js';
import { RedisModule } from './infrastructure/cache/redis.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { ContainerModule } from './modules/container/container.module.js';
import { LessonModule } from './modules/lesson/lesson.module.js';
import { VocabularyModule } from './modules/vocabulary/vocabulary.module.js';
import { ExerciseTemplateModule } from './modules/exercise-template/exercise-template.module.js';
import { ExerciseModule } from './modules/exercise/exercise.module.js';
import { GrammarRuleModule } from './modules/grammar-rule/grammar-rule.module.js';
import { AccessControlModule } from './shared/access-control/access-control.module.js';
import { AccessControlWiringModule } from './shared/access-control/access-control-wiring.module.js';
import { DiscoveryModule } from './shared/discovery/discovery.module.js';
import { TagModule } from './modules/tag/tag.module.js';
import { ContentRelationModule } from './modules/content-relation/content-relation.module.js';
import { InternalModule } from './modules/internal/internal.module.js';
import { GroupEntitlementModule } from './infrastructure/messaging/group-entitlement.module.js';
import { CanDoModule } from './modules/can-do/can-do.module.js';
import { UserErasureModule } from './modules/user-erasure/user-erasure.module.js';
import { UserDataExportModule } from './modules/user-data-export/user-data-export.module.js';
import { SchoolLifecycleModule } from './modules/school-lifecycle/school-lifecycle.module.js';
import { SkillsModule } from './shared/skills/skills.module.js';
import { CoverageRecipeModule } from './modules/coverage-recipe/coverage-recipe.module.js';
import { PersonalVocabularyModule } from './modules/personal-vocabulary/personal-vocabulary.module.js';
import { ProsodyModule } from './modules/prosody/prosody.module.js';
import { SoundAtomModule } from './modules/sound-atom/sound-atom.module.js';
import { GrammarCatalogModule } from './modules/grammar-catalog/grammar-catalog.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';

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
              ? {
                  target: 'pino-pretty',
                  options: { colorize: true, singleLine: false },
                }
              : undefined,
            level,
            redact: ['req.headers.authorization'],
          },
        };
      },
    }),
    JwtModule,
    PrismaModule,
    AuditModule,
    RabbitmqModule,
    RedisModule,
    CqrsModule,
    ScheduleModule.forRoot(),
    HealthModule,
    ContainerModule,
    LessonModule,
    VocabularyModule,
    ExerciseTemplateModule,
    ExerciseModule,
    GrammarRuleModule,
    AccessControlModule,
    AccessControlWiringModule,
    DiscoveryModule,
    SkillsModule,
    CoverageRecipeModule,
    PersonalVocabularyModule,
    ProsodyModule,
    SoundAtomModule,
    GrammarCatalogModule,
    CatalogModule,
    TagModule,
    ContentRelationModule,
    InternalModule,
    GroupEntitlementModule,
    CanDoModule,
    UserErasureModule,
    UserDataExportModule,
    SchoolLifecycleModule,
  ],
  controllers: [],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class AppModule {}
