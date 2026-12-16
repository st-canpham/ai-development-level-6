import { describe, expect, it } from 'vitest';
import { HealthResponseSchema } from './health.schema';

const VALID = { status: 'ok', uptimeSeconds: 0, db: 'up' } as const;

describe('HealthResponseSchema', () => {
  it.each([VALID, { status: 'degraded', uptimeSeconds: 12.5, db: 'down' }])(
    'accepts %o',
    (value) => {
      expect(HealthResponseSchema.parse(value)).toEqual(value);
    },
  );

  it.each([
    { ...VALID, status: 'down' },
    { ...VALID, status: '' },
    { ...VALID, db: 'unknown' },
    { ...VALID, db: '' },
    { ...VALID, uptimeSeconds: -0.001 },
    { ...VALID, uptimeSeconds: '1' },
    { status: 'ok', db: 'up' },
  ])('rejects %o', (value) => {
    expect(HealthResponseSchema.safeParse(value).success).toBe(false);
  });
});
