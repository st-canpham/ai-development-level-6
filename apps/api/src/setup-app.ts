import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import type { Env } from './config/env.schema';

/** Shared bootstrap used by main.ts and e2e tests, so both run the same app. */
export const setupApp = (app: INestApplication): void => {
  const config = app.get(ConfigService<Env, true>);
  // Web clients send the refresh token as a cookie (`withCredentials`), so
  // CORS allows credentials for the one configured origin (never `*`).
  app.enableCors({
    origin: config.get('CORS_ORIGIN', { infer: true }),
    credentials: true,
  });
  app.use(cookieParser());

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Travel Map Planner API')
      .setVersion('0.0.1')
      .addBearerAuth()
      .build(),
  );
  SwaggerModule.setup('docs', app, cleanupOpenApiDoc(document));
};
