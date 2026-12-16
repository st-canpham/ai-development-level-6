import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import type { Env } from './config/env.schema';

/** Shared bootstrap used by main.ts and e2e tests, so both run the same app. */
export const setupApp = (app: INestApplication): void => {
  const config = app.get(ConfigService<Env, true>);
  app.enableCors({ origin: config.get('CORS_ORIGIN', { infer: true }) });

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Travel Map Planner API')
      .setVersion('0.0.1')
      .build(),
  );
  SwaggerModule.setup('docs', app, cleanupOpenApiDoc(document));
};
