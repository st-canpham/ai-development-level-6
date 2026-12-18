import {
  Controller,
  Get,
  Module,
  Param,
  UseGuards,
  type INestApplication,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { GoogleIdentity } from '@travel/core';
import {
  AuthErrorResponseSchema,
  MeResponseSchema,
  TokenPairResponseSchema,
  type TokenPairResponse,
} from '@travel/shared';
import { decodeJwt, SignJWT } from 'jose';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module';
import { validateEnv, type Env } from '../src/config/env.schema';
import { AccessTokenGuard } from '../src/modules/auth/access-token.guard';
import { authError } from '../src/modules/auth/auth-errors';
import type { AuthPrincipal } from '../src/modules/auth/auth.interface';
import { AuthModule } from '../src/modules/auth/auth.module';
import { CurrentUser } from '../src/modules/auth/current-user.decorator';
import { assertOwned } from '../src/modules/auth/ownership';
import { InMemorySessionRepository } from '../src/modules/auth/repositories/in-memory-session.repository';
import { InMemoryUserRepository } from '../src/modules/auth/repositories/in-memory-user.repository';
import {
  OWNED_RESOURCE_TRANSFERS,
  type OwnedResourceTransfer,
} from '../src/modules/auth/repositories/owned-resource-transfer.interface';
import { SESSION_REPOSITORY } from '../src/modules/auth/repositories/session.repository.interface';
import { USER_REPOSITORY } from '../src/modules/auth/repositories/user.repository.interface';
import { CLOCK } from '../src/providers/clock/clock.interface';
import { DB_CONNECTION } from '../src/providers/db/db.module';
import {
  FakeGoogleIdTokenVerifier,
  fakeGoogleIdToken,
} from '../src/providers/google-identity/fake-google-id-token-verifier';
import { GOOGLE_ID_TOKEN_VERIFIER } from '../src/providers/google-identity/google-id-token-verifier.interface';
import { setupApp } from '../src/setup-app';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const WEB = { name: 'X-Auth-Client', value: 'web' };
const AN: GoogleIdentity = {
  sub: 'g-100',
  email: 'an@example.com',
  emailVerified: true,
  name: 'An Nguyen',
  picture: 'https://lh3.googleusercontent.com/a/an.png',
};
const AN_PROFILE = {
  role: 'user',
  email: 'an@example.com',
  displayName: 'An Nguyen',
  avatarUrl: 'https://lh3.googleusercontent.com/a/an.png',
};
const GUEST_PROFILE = {
  role: 'guest',
  email: null,
  displayName: null,
  avatarUrl: null,
};
// JWT-shaped, but neither a fake token nor signed by Google.
const NOT_A_GOOGLE_JWT = ['{"alg":"RS256"}', '{}', 'signature']
  .map((part) => Buffer.from(part).toString('base64url'))
  .join('.');
const NOT_FOUND = {
  statusCode: 404,
  code: 'RESOURCE_NOT_FOUND',
  message: 'Resource not found',
};

// Owned data does not exist yet (#15 adds trips): this map stands in for an
// owned table, the transfer below moves its rows, and the controller reads
// them through the real guard and assertOwned().
interface OwnedResource {
  id: string;
  ownerId: string;
  name: string;
}
const resources = new Map<string, OwnedResource>();

@Controller('test-resources')
class OwnedResourceTestController {
  @Get(':id')
  @UseGuards(AccessTokenGuard)
  get(
    @Param('id') id: string,
    @CurrentUser() principal: AuthPrincipal | null,
  ): OwnedResource {
    if (principal === null) {
      throw authError('AUTH_REQUIRED');
    }
    return assertOwned(resources.get(id), principal);
  }
}

@Module({ imports: [AuthModule], controllers: [OwnedResourceTestController] })
class OwnedResourceTestModule {}

const refreshCookie = (headers: Record<string, unknown>): string[] | null => {
  const raw = headers['set-cookie'];
  const cookies = Array.isArray(raw) ? raw.map(String) : [];
  const cookie = cookies.find((value) => value.startsWith('refresh_token='));
  return cookie === undefined ? null : cookie.split(/;\s*/);
};

const cookieValue = (headers: Record<string, unknown>): string => {
  const cookie = refreshCookie(headers);
  if (cookie === null) {
    throw new Error('no refresh_token cookie');
  }
  return (cookie[0] ?? '').slice('refresh_token='.length);
};

const unauthorized = (code: string) => ({
  statusCode: 401,
  code,
  message: expect.any(String),
});

describe('auth API (e2e)', () => {
  let app: INestApplication;
  let clock: { now: Date };
  let users: InMemoryUserRepository;
  let sessions: InMemorySessionRepository;
  let transferCalls: unknown[][];

  const http = () => request(app.getHttpServer());

  const startGuest = async (): Promise<TokenPairResponse> => {
    const response = await http().post('/auth/guest');
    expect(response.status).toBe(201);
    return TokenPairResponseSchema.parse(response.body);
  };

  const signIn = async (
    identity: GoogleIdentity,
    accessToken?: string,
  ): Promise<TokenPairResponse> => {
    const call = http().post('/auth/google');
    if (accessToken !== undefined) {
      call.set('Authorization', `Bearer ${accessToken}`);
    }
    const response = await call.send({ idToken: fakeGoogleIdToken(identity) });
    expect(response.status).toBe(200);
    return TokenPairResponseSchema.parse(response.body);
  };

  const refreshToken = (pair: TokenPairResponse): string => {
    if (pair.refreshToken === undefined) {
      throw new Error('no refreshToken in the body');
    }
    return pair.refreshToken;
  };

  // Boots AppModule with in-memory repositories; `config` replaces the
  // ConfigService that AppModule validated from process.env at import time.
  const createApp = async (
    config?: ConfigService<Env, true>,
  ): Promise<INestApplication> => {
    const ownedResourceTransfer: OwnedResourceTransfer = {
      name: 'test-resources',
      transfer: (from, to, tx) => {
        transferCalls.push([from, to, tx]);
        for (const resource of resources.values()) {
          if (resource.ownerId === from) {
            resource.ownerId = to;
          }
        }
        return Promise.resolve();
      },
    };
    let builder = Test.createTestingModule({
      imports: [AppModule, OwnedResourceTestModule],
    })
      .overrideProvider(DB_CONNECTION)
      .useValue({
        db: {},
        pool: { query: () => Promise.resolve({ rows: [] }), end: vi.fn() },
      })
      .overrideProvider(USER_REPOSITORY)
      .useValue(users)
      .overrideProvider(SESSION_REPOSITORY)
      .useValue(sessions)
      // Always the fake: a developer's local config may set GOOGLE_OAUTH_CLIENT_ID.
      .overrideProvider(GOOGLE_ID_TOKEN_VERIFIER)
      .useValue(new FakeGoogleIdTokenVerifier())
      .overrideProvider(CLOCK)
      .useValue(() => clock.now)
      .overrideProvider(OWNED_RESOURCE_TRANSFERS)
      .useValue([ownedResourceTransfer]);
    if (config !== undefined) {
      builder = builder.overrideProvider(ConfigService).useValue(config);
    }
    const moduleRef = await builder.compile();
    const created = moduleRef.createNestApplication({ logger: false });
    setupApp(created);
    await created.init();
    return created;
  };

  // The same env as this run (AUTH_FAKE_GOOGLE_VERIFIER from the vitest
  // config included), only NODE_ENV differs.
  const bootInDevelopment = async (): Promise<void> => {
    await app.close();
    app = await createApp(
      new ConfigService<Env, true>(
        validateEnv({ ...process.env, NODE_ENV: 'development' }),
      ),
    );
  };

  beforeEach(async () => {
    clock = { now: new Date('2026-01-01T00:00:00Z') };
    sessions = new InMemorySessionRepository();
    users = new InMemoryUserRepository(
      (id) => sessions.deleteAllForUser(id),
      (id, now) => void sessions.revokeAllForUser(id, now),
    );
    transferCalls = [];
    resources.clear();
    app = await createApp();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('REQ-13-1 guest session without sign-up', () => {
    it('REQ-13-1: POST /auth/guest at 2026-01-01T00:00:00Z answers 201 with a token pair', async () => {
      const response = await http().post('/auth/guest');

      expect(response.status).toBe(201);
      expect(TokenPairResponseSchema.parse(response.body)).toEqual({
        accessToken: expect.any(String),
        accessTokenExpiresIn: 900,
        refreshToken: expect.any(String),
        refreshTokenExpiresAt: '2026-01-31T00:00:00.000Z',
        user: { id: expect.stringMatching(UUID), ...GUEST_PROFILE },
      });
      expect(refreshCookie(response.headers)).toBeNull();
      expect(users.users.size).toBe(1);
    });

    it('REQ-13-1: two guests are two users', async () => {
      const first = await startGuest();
      const second = await startGuest();

      expect(first.user.id).not.toBe(second.user.id);
    });

    it('REQ-13-1: a web client gets the refresh token only as an HttpOnly cookie', async () => {
      const response = await http()
        .post('/auth/guest')
        .set(WEB.name, WEB.value);

      expect(response.status).toBe(201);
      const body = TokenPairResponseSchema.parse(response.body);
      expect(response.body).not.toHaveProperty('refreshToken');
      expect(body.user.role).toBe('guest');
      const cookie = refreshCookie(response.headers);
      expect(cookie?.[0]).toMatch(/^refresh_token=[0-9a-f-]{36}\.[\w-]{43}$/);
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');
      expect(cookie).toContain('Path=/auth');
      expect(cookie).toContain('Max-Age=2592000');
      expect(cookie).toContain('Secure');
    });

    describe('with NODE_ENV=development', () => {
      beforeEach(bootInDevelopment);

      it('REQ-13-1: a web guest gets the refresh cookie without Secure', async () => {
        const response = await http()
          .post('/auth/guest')
          .set(WEB.name, WEB.value);

        expect(response.status).toBe(201);
        const cookie = refreshCookie(response.headers);
        expect(cookie?.[0]).toMatch(/^refresh_token=[0-9a-f-]{36}\.[\w-]{43}$/);
        expect(cookie).toContain('HttpOnly');
        expect(cookie).toContain('SameSite=Lax');
        expect(cookie).toContain('Path=/auth');
        expect(cookie).not.toContain('Secure');
      });
    });
  });

  describe('REQ-13-2 Google sign-in creates or reuses a user', () => {
    it('REQ-13-2: the first sign-in for g-100 answers 200 with a new user', async () => {
      const response = await http()
        .post('/auth/google')
        .send({ idToken: fakeGoogleIdToken(AN) });

      expect(response.status).toBe(200);
      expect(TokenPairResponseSchema.parse(response.body)).toEqual({
        accessToken: expect.any(String),
        accessTokenExpiresIn: 900,
        refreshToken: expect.any(String),
        refreshTokenExpiresAt: '2026-01-31T00:00:00.000Z',
        user: { id: expect.stringMatching(UUID), ...AN_PROFILE },
      });
    });

    it('REQ-13-2: a later sign-in for g-100 reuses U1 with the new name "An N."', async () => {
      const first = await signIn(AN);

      const later = await signIn({ ...AN, name: 'An N.' });

      expect(later.user).toEqual({
        id: first.user.id,
        ...AN_PROFILE,
        displayName: 'An N.',
      });
      const linked = [...users.users.values()].filter(
        (user) => user.googleSub === 'g-100',
      );
      expect(linked).toHaveLength(1);
    });

    it('REQ-13-2: email_verified false answers 401 GOOGLE_EMAIL_NOT_VERIFIED and creates no user', async () => {
      const response = await http()
        .post('/auth/google')
        .send({ idToken: fakeGoogleIdToken({ ...AN, emailVerified: false }) });

      expect(response.status).toBe(401);
      expect(AuthErrorResponseSchema.parse(response.body)).toEqual(
        unauthorized('GOOGLE_EMAIL_NOT_VERIFIED'),
      );
      expect(users.users.size).toBe(0);
    });

    it('REQ-13-2: an invalid ID token answers 401 GOOGLE_TOKEN_INVALID and creates no user', async () => {
      const response = await http()
        .post('/auth/google')
        .send({ idToken: NOT_A_GOOGLE_JWT });

      expect(response.status).toBe(401);
      expect(AuthErrorResponseSchema.parse(response.body)).toEqual(
        unauthorized('GOOGLE_TOKEN_INVALID'),
      );
      expect(users.users.size).toBe(0);
    });

    it.each([
      ['{}', {}],
      ['an empty idToken', { idToken: '' }],
      ['an idToken of 4097 characters', { idToken: 'a'.repeat(4097) }],
    ])('REQ-13-2: the body %s answers 400', async (_label, body) => {
      const response = await http().post('/auth/google').send(body);

      expect(response.status).toBe(400);
      expect(users.users.size).toBe(0);
    });

    it('REQ-13-2: a caller access token that is not valid answers 401 AUTH_TOKEN_INVALID', async () => {
      const response = await http()
        .post('/auth/google')
        .set('Authorization', 'Bearer abc')
        .send({ idToken: fakeGoogleIdToken(AN) });

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized('AUTH_TOKEN_INVALID'));
      expect(users.users.size).toBe(0);
    });
  });

  describe('REQ-13-3 guest data moves to the signed-in account', () => {
    it('REQ-13-3: guest G1 signing in to new account g-200 keeps id G1 and its resources; R1 stops working', async () => {
      const g1 = await startGuest();
      resources.set('T1', { id: 'T1', ownerId: g1.user.id, name: 'Hoi An' });

      const pair = await signIn({ ...AN, sub: 'g-200' }, g1.accessToken);

      expect(pair.user).toEqual({ id: g1.user.id, ...AN_PROFILE });
      expect(transferCalls).toEqual([]);
      const own = await http()
        .get('/test-resources/T1')
        .set('Authorization', `Bearer ${pair.accessToken}`);
      expect(own.status).toBe(200);
      expect(own.body).toEqual({
        id: 'T1',
        ownerId: g1.user.id,
        name: 'Hoi An',
      });
      const refresh = await http()
        .post('/auth/refresh')
        .send({ refreshToken: refreshToken(g1) });
      expect(refresh.status).toBe(401);
      expect(refresh.body).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
    });

    it('REQ-13-3: guest G2 signing in to g-100 (user U1) moves its resources to U1 and G2 is gone', async () => {
      const u1 = await signIn(AN);
      const g2 = await startGuest();
      resources.set('T2', { id: 'T2', ownerId: g2.user.id, name: 'Hue' });

      const pair = await signIn(AN, g2.accessToken);

      expect(pair.user).toEqual(u1.user);
      expect(transferCalls).toEqual([[g2.user.id, u1.user.id, null]]);
      expect(resources.get('T2')?.ownerId).toBe(u1.user.id);
      const moved = await http()
        .get('/test-resources/T2')
        .set('Authorization', `Bearer ${pair.accessToken}`);
      expect(moved.status).toBe(200);
      const me = await http()
        .get('/me')
        .set('Authorization', `Bearer ${g2.accessToken}`);
      expect(me.status).toBe(401);
      expect(me.body).toEqual(unauthorized('AUTH_TOKEN_INVALID'));
      const refresh = await http()
        .post('/auth/refresh')
        .send({ refreshToken: refreshToken(g2) });
      expect(refresh.status).toBe(401);
      expect(refresh.body).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
    });

    it('REQ-13-3: user U1 signing in to g-300 (user U3) gets U3; U1 and its resources are unchanged', async () => {
      const u1 = await signIn(AN);
      const u3 = await signIn({
        ...AN,
        sub: 'g-300',
        email: 'ba@example.com',
        name: 'Ba Tran',
      });
      resources.set('T3', { id: 'T3', ownerId: u1.user.id, name: 'Sa Pa' });

      const pair = await signIn(
        { ...AN, sub: 'g-300', email: 'ba@example.com', name: 'Ba Tran' },
        u1.accessToken,
      );

      expect(pair.user).toEqual(u3.user);
      expect(transferCalls).toEqual([]);
      expect(resources.get('T3')?.ownerId).toBe(u1.user.id);
      const me = await http()
        .get('/me')
        .set('Authorization', `Bearer ${u1.accessToken}`);
      expect(me.status).toBe(200);
      expect(MeResponseSchema.parse(me.body)).toEqual(u1.user);
    });
  });

  describe('REQ-13-4 current user profile behind a valid access token', () => {
    it('REQ-13-4: U1 gets its profile from GET /me', async () => {
      const u1 = await signIn(AN);

      const response = await http()
        .get('/me')
        .set('Authorization', `Bearer ${u1.accessToken}`);

      expect(response.status).toBe(200);
      expect(MeResponseSchema.parse(response.body)).toEqual({
        id: u1.user.id,
        ...AN_PROFILE,
      });
    });

    it('REQ-13-4: no Authorization header answers 401 AUTH_REQUIRED', async () => {
      const response = await http().get('/me');

      expect(response.status).toBe(401);
      expect(AuthErrorResponseSchema.parse(response.body)).toEqual(
        unauthorized('AUTH_REQUIRED'),
      );
    });

    it('REQ-13-4: a token issued at 10:00:00 answers 200 at 10:14:59 and 401 AUTH_TOKEN_EXPIRED at 10:15:00', async () => {
      clock.now = new Date('2026-01-01T10:00:00Z');
      const guest = await startGuest();

      clock.now = new Date('2026-01-01T10:14:59Z');
      const inside = await http()
        .get('/me')
        .set('Authorization', `Bearer ${guest.accessToken}`);
      clock.now = new Date('2026-01-01T10:15:00Z');
      const outside = await http()
        .get('/me')
        .set('Authorization', `Bearer ${guest.accessToken}`);

      expect(inside.status).toBe(200);
      expect(MeResponseSchema.parse(inside.body)).toEqual(guest.user);
      expect(outside.status).toBe(401);
      expect(outside.body).toEqual(unauthorized('AUTH_TOKEN_EXPIRED'));
    });

    it('REQ-13-4: a token whose payload was changed after signing answers 401 AUTH_TOKEN_INVALID', async () => {
      const guest = await startGuest();
      const [header, , signature] = guest.accessToken.split('.');
      const payload = Buffer.from(
        JSON.stringify({ ...decodeJwt(guest.accessToken), role: 'admin' }),
      ).toString('base64url');

      const response = await http()
        .get('/me')
        .set('Authorization', `Bearer ${header}.${payload}.${signature}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized('AUTH_TOKEN_INVALID'));
    });

    it('REQ-13-4: a token signed with another secret answers 401 AUTH_TOKEN_INVALID', async () => {
      const guest = await startGuest();
      const foreign = await new SignJWT(decodeJwt(guest.accessToken))
        .setProtectedHeader({ alg: 'HS256' })
        .sign(new TextEncoder().encode('another-secret-of-32-characters!'));

      const response = await http()
        .get('/me')
        .set('Authorization', `Bearer ${foreign}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized('AUTH_TOKEN_INVALID'));
    });

    it('REQ-13-4: the text abc answers 401 AUTH_TOKEN_INVALID', async () => {
      const response = await http()
        .get('/me')
        .set('Authorization', 'Bearer abc');

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized('AUTH_TOKEN_INVALID'));
    });
  });

  describe('REQ-13-5 refresh token rotation', () => {
    it('REQ-13-5: R1 refreshed at 2026-01-10 answers 200 with R2 expiring 2026-02-09T00:00:00.000Z', async () => {
      const first = await startGuest();
      clock.now = new Date('2026-01-10T00:00:00Z');

      const response = await http()
        .post('/auth/refresh')
        .send({ refreshToken: refreshToken(first) });

      expect(response.status).toBe(200);
      const second = TokenPairResponseSchema.parse(response.body);
      expect(second).toEqual({
        accessToken: expect.any(String),
        accessTokenExpiresIn: 900,
        refreshToken: expect.any(String),
        refreshTokenExpiresAt: '2026-02-09T00:00:00.000Z',
        user: first.user,
      });
      expect(second.refreshToken).not.toBe(first.refreshToken);
      expect(second.accessToken).not.toBe(first.accessToken);
    });

    it('REQ-13-5: reusing rotated R1 answers 401 and ends the session, so R2 fails too', async () => {
      const first = await startGuest();
      clock.now = new Date('2026-01-10T00:00:00Z');
      const rotated = await http()
        .post('/auth/refresh')
        .send({ refreshToken: refreshToken(first) });
      expect(rotated.status).toBe(200);
      const r2 = TokenPairResponseSchema.parse(rotated.body).refreshToken;

      const reuse = await http()
        .post('/auth/refresh')
        .send({ refreshToken: refreshToken(first) });
      const after = await http()
        .post('/auth/refresh')
        .send({ refreshToken: r2 });

      expect(reuse.status).toBe(401);
      expect(reuse.body).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
      expect(after.status).toBe(401);
      expect(after.body).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
    });

    it('REQ-13-5: two refreshes with R1 at once answer one 200 and one 401 REFRESH_TOKEN_INVALID; the 200 token then gets 401', async () => {
      const first = await startGuest();
      clock.now = new Date('2026-01-10T00:00:00Z');
      // Both requests read the session before either stores a new hash: each
      // findById waits until two reads have happened.
      const read = sessions.findById.bind(sessions);
      let reads = 0;
      let release: () => void = () => undefined;
      const bothRead = new Promise<void>((resolve) => {
        release = resolve;
      });
      const held = vi
        .spyOn(sessions, 'findById')
        .mockImplementation(async (id) => {
          const session = await read(id);
          reads += 1;
          if (reads >= 2) {
            release();
          }
          await bothRead;
          return session;
        });

      const responses = await Promise.all([
        http()
          .post('/auth/refresh')
          .send({ refreshToken: refreshToken(first) }),
        http()
          .post('/auth/refresh')
          .send({ refreshToken: refreshToken(first) }),
      ]);
      held.mockRestore();

      expect(reads).toBe(2);
      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 401,
      ]);
      const ok = responses.find((response) => response.status === 200);
      const rejected = responses.find((response) => response.status === 401);
      expect(rejected?.body).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
      const winner = TokenPairResponseSchema.parse(ok?.body);
      expect(winner.refreshTokenExpiresAt).toBe('2026-02-09T00:00:00.000Z');

      const after = await http()
        .post('/auth/refresh')
        .send({ refreshToken: refreshToken(winner) });

      expect(after.status).toBe(401);
      expect(after.body).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
    });

    it('REQ-13-5: a token issued 2026-01-01T00:00:00Z answers 200 at 2026-01-30T23:59:59Z', async () => {
      const first = await startGuest();
      clock.now = new Date('2026-01-30T23:59:59Z');

      const response = await http()
        .post('/auth/refresh')
        .send({ refreshToken: refreshToken(first) });

      expect(response.status).toBe(200);
      expect(
        TokenPairResponseSchema.parse(response.body).refreshTokenExpiresAt,
      ).toBe('2026-03-01T23:59:59.000Z');
    });

    it('REQ-13-5: a token issued 2026-01-01T00:00:00Z answers 401 at 2026-01-31T00:00:00Z', async () => {
      const first = await startGuest();
      clock.now = new Date('2026-01-31T00:00:00Z');

      const response = await http()
        .post('/auth/refresh')
        .send({ refreshToken: refreshToken(first) });

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
    });

    it('REQ-13-5: a web client refreshes with the cookie and gets a new cookie, no body token', async () => {
      const guest = await http().post('/auth/guest').set(WEB.name, WEB.value);
      const r1 = cookieValue(guest.headers);
      clock.now = new Date('2026-01-10T00:00:00Z');

      const response = await http()
        .post('/auth/refresh')
        .set(WEB.name, WEB.value)
        .set('Cookie', `refresh_token=${r1}`);

      expect(response.status).toBe(200);
      expect(TokenPairResponseSchema.parse(response.body)).toMatchObject({
        refreshTokenExpiresAt: '2026-02-09T00:00:00.000Z',
      });
      expect(response.body).not.toHaveProperty('refreshToken');
      const r2 = cookieValue(response.headers);
      expect(r2).not.toBe(r1);
      expect(r2).toMatch(/^[0-9a-f-]{36}\.[\w-]{43}$/);
      expect(refreshCookie(response.headers)).toContain('Max-Age=2592000');
      expect(refreshCookie(response.headers)).toContain('Secure');
    });

    describe('with NODE_ENV=development', () => {
      beforeEach(bootInDevelopment);

      it('REQ-13-5: a web refresh sets the new cookie without Secure', async () => {
        const guest = await http().post('/auth/guest').set(WEB.name, WEB.value);
        const r1 = cookieValue(guest.headers);

        const response = await http()
          .post('/auth/refresh')
          .set(WEB.name, WEB.value)
          .set('Cookie', `refresh_token=${r1}`);

        expect(response.status).toBe(200);
        const r2 = cookieValue(response.headers);
        expect(r2).not.toBe(r1);
        const cookie = refreshCookie(response.headers);
        expect(cookie).toContain('HttpOnly');
        expect(cookie).toContain('Path=/auth');
        expect(cookie).not.toContain('Secure');
      });
    });

    it('REQ-13-5: { refreshToken: "not-a-token" } answers 401 REFRESH_TOKEN_INVALID', async () => {
      const response = await http()
        .post('/auth/refresh')
        .send({ refreshToken: 'not-a-token' });

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
    });

    it('REQ-13-5: no body and no cookie answers 401 REFRESH_TOKEN_INVALID', async () => {
      const response = await http().post('/auth/refresh');

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
    });

    it('REQ-13-5: the cookie is not read for a client that is not web', async () => {
      const guest = await http().post('/auth/guest').set(WEB.name, WEB.value);

      const response = await http()
        .post('/auth/refresh')
        .set('Cookie', `refresh_token=${cookieValue(guest.headers)}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
    });
  });

  describe('REQ-13-6 sign-out ends the session', () => {
    it('REQ-13-6: logout with R1 answers 204, then refresh with R1 answers 401', async () => {
      const first = await startGuest();

      const logout = await http()
        .post('/auth/logout')
        .send({ refreshToken: refreshToken(first) });
      const refresh = await http()
        .post('/auth/refresh')
        .send({ refreshToken: refreshToken(first) });

      expect(logout.status).toBe(204);
      expect(refresh.status).toBe(401);
      expect(refresh.body).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
    });

    it('REQ-13-6: a web logout answers 204 and clears the cookie (Max-Age=0, Path=/auth)', async () => {
      const guest = await http().post('/auth/guest').set(WEB.name, WEB.value);
      const r1 = cookieValue(guest.headers);

      const logout = await http()
        .post('/auth/logout')
        .set(WEB.name, WEB.value)
        .set('Cookie', `refresh_token=${r1}`);
      const refresh = await http()
        .post('/auth/refresh')
        .set(WEB.name, WEB.value)
        .set('Cookie', `refresh_token=${r1}`);

      expect(logout.status).toBe(204);
      const cookie = refreshCookie(logout.headers);
      expect(cookie?.[0]).toBe('refresh_token=');
      expect(cookie).toContain('Max-Age=0');
      expect(cookie).toContain('Path=/auth');
      expect(refresh.status).toBe(401);
      expect(refresh.body).toEqual(unauthorized('REFRESH_TOKEN_INVALID'));
    });

    it('REQ-13-6: logging out with R1 a second time answers 204', async () => {
      const first = await startGuest();
      await http()
        .post('/auth/logout')
        .send({ refreshToken: refreshToken(first) });

      const again = await http()
        .post('/auth/logout')
        .send({ refreshToken: refreshToken(first) });

      expect(again.status).toBe(204);
    });

    it.each([
      ['{ refreshToken: "not-a-token" }', { refreshToken: 'not-a-token' }],
      ['an empty body', {}],
    ])('REQ-13-6: logout with %s answers 204', async (_label, body) => {
      const response = await http().post('/auth/logout').send(body);

      expect(response.status).toBe(204);
    });

    it('REQ-13-6: U1 logging out with R1 keeps device S1 signed in', async () => {
      const r1 = await signIn(AN);
      const s1 = await signIn(AN);

      await http()
        .post('/auth/logout')
        .send({ refreshToken: refreshToken(r1) });
      const response = await http()
        .post('/auth/refresh')
        .send({ refreshToken: refreshToken(s1) });

      expect(response.status).toBe(200);
      expect(TokenPairResponseSchema.parse(response.body).user.id).toBe(
        r1.user.id,
      );
    });
  });

  describe('REQ-13-7 owner-only access to resources', () => {
    it('REQ-13-7: guest G1 requesting a resource of guest G2 gets 404 RESOURCE_NOT_FOUND', async () => {
      const g1 = await startGuest();
      const g2 = await startGuest();
      resources.set('T2', { id: 'T2', ownerId: g2.user.id, name: 'Hue' });

      const response = await http()
        .get('/test-resources/T2')
        .set('Authorization', `Bearer ${g1.accessToken}`);

      expect(response.status).toBe(404);
      expect(response.body).toEqual(NOT_FOUND);
    });

    it('REQ-13-7: a missing id and a resource of U3 give U1 the same 404 body', async () => {
      const u1 = await signIn(AN);
      const u3 = await signIn({ ...AN, sub: 'g-300', email: 'ba@example.com' });
      resources.set('T3', { id: 'T3', ownerId: u3.user.id, name: 'Sa Pa' });

      const missing = await http()
        .get('/test-resources/T404')
        .set('Authorization', `Bearer ${u1.accessToken}`);
      const foreign = await http()
        .get('/test-resources/T3')
        .set('Authorization', `Bearer ${u1.accessToken}`);

      expect(missing.status).toBe(404);
      expect(missing.body).toEqual(NOT_FOUND);
      expect(foreign.status).toBe(404);
      expect(foreign.body).toEqual(missing.body);
    });

    it('REQ-13-7: guest G1 gets its own resource', async () => {
      const g1 = await startGuest();
      resources.set('T1', { id: 'T1', ownerId: g1.user.id, name: 'Hoi An' });

      const response = await http()
        .get('/test-resources/T1')
        .set('Authorization', `Bearer ${g1.accessToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: 'T1',
        ownerId: g1.user.id,
        name: 'Hoi An',
      });
    });
  });

  describe('unchanged behavior', () => {
    it('GET /health needs no access token', async () => {
      const response = await http().get('/health');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ status: 'ok', db: 'up' });
    });

    it('CORS allows credentials for the configured web origin only', async () => {
      const origin = app.get(ConfigService).get<string>('CORS_ORIGIN');

      const response = await http()
        .options('/auth/refresh')
        .set('Origin', origin ?? '')
        .set('Access-Control-Request-Method', 'POST');

      expect(origin).toMatch(/^http:\/\/localhost:\d+$/);
      expect(response.headers['access-control-allow-origin']).toBe(origin);
      expect(response.headers['access-control-allow-credentials']).toBe('true');
    });
  });
});
