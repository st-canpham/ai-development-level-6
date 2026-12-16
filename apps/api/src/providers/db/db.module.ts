import {
  Global,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createDb, type DbConnection } from '@travel/db';
import type { Env } from '../../config/env.schema';

export const DB_CONNECTION = Symbol('DB_CONNECTION');

@Global()
@Module({
  providers: [
    {
      provide: DB_CONNECTION,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): DbConnection => {
        const logger = new Logger('Database');
        return createDb(config.get('DATABASE_URL', { infer: true }), {
          onPoolError: (error) =>
            logger.warn(`Idle connection lost: ${error.message}`),
        });
      },
    },
  ],
  exports: [DB_CONNECTION],
})
export class DbModule implements OnApplicationShutdown {
  constructor(
    @Inject(DB_CONNECTION) private readonly connection: DbConnection,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await this.connection.pool.end();
  }
}
