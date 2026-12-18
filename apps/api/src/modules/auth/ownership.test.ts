import { HttpException } from '@nestjs/common';
import type { Principal } from '@travel/core';
import { describe, expect, it } from 'vitest';
import { assertOwned } from './ownership';

const G1: Principal = { userId: 'G1', role: 'guest' };
const U1: Principal = { userId: 'U1', role: 'user' };
const NOT_FOUND = {
  statusCode: 404,
  code: 'RESOURCE_NOT_FOUND',
  message: 'Resource not found',
};

const thrownBy = (run: () => unknown): HttpException => {
  try {
    run();
  } catch (error) {
    if (error instanceof HttpException) {
      return error;
    }
    throw error;
  }
  throw new Error('expected an HttpException');
};

describe('REQ-13-7 assertOwned', () => {
  it('REQ-13-7: returns the resource when guest G1 owns it', () => {
    const resource = { id: 'T1', ownerId: 'G1', name: 'Da Nang' };

    expect(assertOwned(resource, G1)).toBe(resource);
  });

  it('REQ-13-7: guest G1 gets 404 RESOURCE_NOT_FOUND for a resource of guest G2', () => {
    const error = thrownBy(() => assertOwned({ id: 'T2', ownerId: 'G2' }, G1));

    expect(error.getStatus()).toBe(404);
    expect(error.getResponse()).toEqual(NOT_FOUND);
  });

  it('REQ-13-7: a missing id and a foreign resource give the same 404 body', () => {
    const missing = thrownBy(() => assertOwned(undefined, U1));
    const missingNull = thrownBy(() => assertOwned(null, U1));
    const foreign = thrownBy(() =>
      assertOwned({ id: 'T3', ownerId: 'U3' }, U1),
    );

    expect(missing.getStatus()).toBe(404);
    expect(missing.getResponse()).toEqual(NOT_FOUND);
    expect(missingNull.getStatus()).toBe(404);
    expect(missingNull.getResponse()).toEqual(NOT_FOUND);
    expect(foreign.getStatus()).toBe(404);
    expect(foreign.getResponse()).toEqual(NOT_FOUND);
  });
});
