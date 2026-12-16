import { Inject, Injectable } from '@nestjs/common';
import type { DbConnection } from '@travel/db';
import type { HealthResponse } from '@travel/shared';
import { DB_CONNECTION } from '../../providers/db/db.module';

const DB_PING_TIMEOUT_MS = 2000;

@Injectable()
export class HealthService {
  constructor(
    @Inject(DB_CONNECTION) private readonly connection: DbConnection,
  ) {}

  async check(): Promise<HealthResponse> {
    const isDbUp = await this.pingDb();
    return {
      status: isDbUp ? 'ok' : 'degraded',
      uptimeSeconds: Math.floor(process.uptime()),
      db: isDbUp ? 'up' : 'down',
    };
  }

  private async pingDb(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), DB_PING_TIMEOUT_MS);
    });
    const ping = this.connection.pool
      .query('select 1')
      .then(() => true)
      .catch(() => false);
    try {
      return await Promise.race([ping, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
