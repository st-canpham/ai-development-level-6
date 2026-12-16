import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { HealthResponseSchema } from '@travel/shared';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module';
import { DB_CONNECTION } from '../src/providers/db/db.module';
import { setupApp } from '../src/setup-app';

// The real pool is replaced so e2e tests never need a running database.
const createApp = async (
  query: () => Promise<unknown>,
): Promise<INestApplication> => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DB_CONNECTION)
    .useValue({ db: {}, pool: { query, end: vi.fn() } })
    .compile();
  const app = moduleRef.createNestApplication();
  setupApp(app);
  await app.init();
  return app;
};

describe('GET /health', () => {
  let app: INestApplication;

  afterEach(async () => {
    await app.close();
  });

  it('returns 200 ok when the database answers', async () => {
    app = await createApp(() => Promise.resolve({ rows: [] }));

    const response = await request(app.getHttpServer()).get('/health');

    expect(response.status).toBe(200);
    expect(HealthResponseSchema.parse(response.body)).toMatchObject({
      status: 'ok',
      db: 'up',
    });
  });

  it('returns 503 degraded when the database is down', async () => {
    app = await createApp(() => Promise.reject(new Error('ECONNREFUSED')));

    const response = await request(app.getHttpServer()).get('/health');

    expect(response.status).toBe(503);
    expect(HealthResponseSchema.parse(response.body)).toMatchObject({
      status: 'degraded',
      db: 'down',
    });
  });

  it('serves the OpenAPI document', async () => {
    app = await createApp(() => Promise.resolve({ rows: [] }));

    const response = await request(app.getHttpServer()).get('/docs-json');

    expect(response.status).toBe(200);
    expect(response.body.info).toMatchObject({
      title: 'Travel Map Planner API',
      version: '0.0.1',
    });
    expect(response.body.paths).toHaveProperty('/health');
  });

  it('allows CORS only from the configured web origin', async () => {
    app = await createApp(() => Promise.resolve({ rows: [] }));
    const origin = app.get(ConfigService).get<string>('CORS_ORIGIN');

    const response = await request(app.getHttpServer())
      .get('/health')
      .set('Origin', 'http://evil.example');

    expect(origin).toMatch(/^http:\/\/localhost:\d+$/);
    expect(response.headers['access-control-allow-origin']).toBe(origin);
  });
});
