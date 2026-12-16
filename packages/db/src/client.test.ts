import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDb, type DbConnection } from './client';

describe('createDb', () => {
  let connection: DbConnection | undefined;

  afterEach(async () => {
    await connection?.pool.end();
  });

  it('survives an idle-client error and reports it', () => {
    const onPoolError = vi.fn();
    connection = createDb('postgres://user:pass@127.0.0.1:1/none', {
      onPoolError,
    });
    const error = new Error('terminating connection');

    expect(() => connection?.pool.emit('error', error)).not.toThrow();
    expect(onPoolError).toHaveBeenCalledWith(error);
  });

  it('does not crash when no error callback is given', () => {
    connection = createDb('postgres://user:pass@127.0.0.1:1/none');

    expect(() =>
      connection?.pool.emit('error', new Error('terminating connection')),
    ).not.toThrow();
  });
});
