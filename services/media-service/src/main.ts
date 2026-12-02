import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor.js';
import type { AppConfig } from './config/configuration.js';
import { DATA_EXPORT_MAX_BYTES } from './modules/assets/presentation/controllers/internal-data-exports.controller.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  // A learner's data archive arrives as the zip itself (plan 96, step 15); JSON keeps its default limit.
  app.useBodyParser('raw', { type: 'application/zip', limit: DATA_EXPORT_MAX_BYTES });

  app.useLogger(app.get(Logger));
  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new LoggingInterceptor());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Media Service')
    .setDescription('File upload, storage, and media processing (images, audio, video)')
    .setVersion('0.1.0')
    .addBearerAuth()
    .addTag('health', 'Service health check')
    .addTag('uploads', 'Pre-signed upload flow')
    .addTag('assets', 'Asset management and retrieval')
    .addTag('internal', 'Service-to-service routes (x-internal-token)')
    .addTag('admin', 'Platform admin panel (admin-panel token with an admin level)')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const config = app.get(ConfigService<AppConfig>);
  const port = config.get<AppConfig['app']>('app')?.port ?? 3004;

  await app.listen(port);
}

void bootstrap();
