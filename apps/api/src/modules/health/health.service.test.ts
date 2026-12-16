import type { DbConnection } from '@travel/db';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HealthService } from './health.service';

const serviceWith = (query: () => Promise<unknown>) => {
  const spy = vi.fn(query);
  const connection = {
    db: {},
    pool: { query: spy },
  } as unknown as DbConnection;
  return { service: new HealthService(connection), query: spy };
};

describe('HealthService', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('reports ok when the database answers, with whole uptime seconds', async () => {
    vi.spyOn(process, 'uptime').mockReturnValue(12.9);
    const { service, query } = serviceWith(() => Promise.resolve({ rows: [] }));

    await expect(service.check()).resolves.toEqual({
      status: 'ok',
      uptimeSeconds: 12,
      db: 'up',
    });
    expect(query).toHaveBeenCalledWith('select 1');
  });

  it('reports degraded when the query fails', async () => {
    vi.spyOn(process, 'uptime').mockReturnValue(3);
    const { service } = serviceWith(() =>
      Promise.reject(new Error('ECONNREFUSED')),
    );

    await expect(service.check()).resolves.toEqual({
      status: 'degraded',
      uptimeSeconds: 3,
      db: 'down',
    });
  });

  it('reports degraded when the database does not answer within 2000 ms', async () => {
    vi.useFakeTimers();
    const { service } = serviceWith(() => new Promise(() => undefined));

    const result = service.check();
    await vi.advanceTimersByTimeAsync(1999);
    let settled = false;
    void result.then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toMatchObject({
      status: 'degraded',
      db: 'down',
    });
  });

  it('clears the timeout once the database answers', async () => {
    vi.useFakeTimers();
    const { service } = serviceWith(() => Promise.resolve({ rows: [] }));

    await service.check();

    expect(vi.getTimerCount()).toBe(0);
  });
});
