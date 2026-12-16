import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import type { Env } from './config/env.schema';
import { setupApp } from './setup-app';

const bootstrap = async (): Promise<void> => {
  const app = await NestFactory.create(AppModule);
  setupApp(app);
  const port = app.get(ConfigService<Env, true>).get('PORT', { infer: true });
  await app.listen(port);
  Logger.log(`API listening on http://localhost:${port} (docs: /docs)`);
};

void bootstrap();
