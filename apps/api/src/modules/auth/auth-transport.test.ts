import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  type INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { TokenPairResponse } from '@travel/shared';
import cookieParser from 'cookie-parser';
import type { Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuthConfig, IssuedTokens } from './auth.interface';
import {
  clearRefreshCookie,
  isWebClient,
  readRefreshToken,
  sendTokens,
} from './auth-transport';

const REFRESH =
  '0b0e5d0a-4f6e-4c1e-9a7b-2f3c4d5e6f70.AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8';
const TOKENS: IssuedTokens = {
  accessToken: 'header.payload.signature',
  accessTokenExpiresIn: 900,
  refreshToken: REFRESH,
  refreshTokenExpiresAt: new Date('2026-01-31T00:00:00Z'),
  user: {
    id: '0b0e5d0a-4f6e-4c1e-9a7b-2f3c4d5e6f70',
    role: 'guest',
    email: null,
    displayName: null,
    avatarUrl: null,
  },
};
const BODY_WITHOUT_REFRESH = {
  accessToken: 'header.payload.signature',
  accessTokenExpiresIn: 900,
  refreshTokenExpiresAt: '2026-01-31T00:00:00.000Z',
  user: TOKENS.user,
};

// Each test sets the config the controller hands to the helpers.
let config: AuthConfig;

@Controller('transport')
class TransportTestController {
  @Get('is-web')
  isWeb(@Req() req: Request): { web: boolean } {
    return { web: isWebClient(req) };
  }

  @Post('read')
  @HttpCode(200)
  read(
    @Req() req: Request,
    @Body() body: Record<string, unknown> | undefined,
  ): { token: string | null } {
    const bodyToken =
      typeof body?.refreshToken === 'string' ? body.refreshToken : undefined;
    return { token: readRefreshToken(req, bodyToken) ?? null };
  }

  @Post('send')
  @HttpCode(200)
  send(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): TokenPairResponse {
    return sendTokens(req, res, TOKENS, config);
  }

  @Post('clear')
  @HttpCode(204)
  clear(@Res({ passthrough: true }) res: Response): void {
    clearRefreshCookie(res, config);
  }
}

const refreshCookie = (headers: Record<string, unknown>): string[] | null => {
  const raw = headers['set-cookie'];
  const cookies = Array.isArray(raw) ? raw.map(String) : [];
  const cookie = cookies.find((value) => value.startsWith('refresh_token='));
  return cookie === undefined ? null : cookie.split(/;\s*/);
};

describe('REQ-13-1 REQ-13-5 REQ-13-6 auth transport', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TransportTestController],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.use(cookieParser());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    config = {
      accessTokenTtlSeconds: 900,
      refreshTokenTtlDays: 30,
      secureCookie: false,
    };
  });

  describe('isWebClient', () => {
    it('REQ-13-1: is true for X-Auth-Client: web', async () => {
      const response = await request(app.getHttpServer())
        .get('/transport/is-web')
        .set('X-Auth-Client', 'web');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ web: true });
    });

    it.each(['mobile', 'webview', ''])(
      'REQ-13-1: is false for X-Auth-Client: %j',
      async (value) => {
        const response = await request(app.getHttpServer())
          .get('/transport/is-web')
          .set('X-Auth-Client', value);

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ web: false });
      },
    );

    it('REQ-13-1: is false without the header', async () => {
      const response = await request(app.getHttpServer()).get(
        '/transport/is-web',
      );

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ web: false });
    });
  });

  describe('readRefreshToken', () => {
    it('REQ-13-5: takes the body token from a native client', async () => {
      const response = await request(app.getHttpServer())
        .post('/transport/read')
        .send({ refreshToken: 'R1' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ token: 'R1' });
    });

    it('REQ-13-5: takes the cookie from a web client without a body token', async () => {
      const response = await request(app.getHttpServer())
        .post('/transport/read')
        .set('X-Auth-Client', 'web')
        .set('Cookie', 'refresh_token=R1');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ token: 'R1' });
    });

    it('REQ-13-5: prefers the body token over the cookie', async () => {
      const response = await request(app.getHttpServer())
        .post('/transport/read')
        .set('X-Auth-Client', 'web')
        .set('Cookie', 'refresh_token=R-cookie')
        .send({ refreshToken: 'R-body' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ token: 'R-body' });
    });

    it('REQ-13-5: ignores the cookie of a client that is not web', async () => {
      const response = await request(app.getHttpServer())
        .post('/transport/read')
        .set('Cookie', 'refresh_token=R1');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ token: null });
    });

    it('REQ-13-5: finds nothing for a web client without a cookie', async () => {
      const response = await request(app.getHttpServer())
        .post('/transport/read')
        .set('X-Auth-Client', 'web')
        .set('Cookie', 'other=R1');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ token: null });
    });
  });

  describe('sendTokens', () => {
    it('REQ-13-1: a native client gets the refresh token in the body and no cookie', async () => {
      const response = await request(app.getHttpServer()).post(
        '/transport/send',
      );

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        ...BODY_WITHOUT_REFRESH,
        refreshToken: REFRESH,
      });
      expect(refreshCookie(response.headers)).toBeNull();
    });

    it('REQ-13-1: a web client gets the refresh token only as an HttpOnly cookie', async () => {
      const response = await request(app.getHttpServer())
        .post('/transport/send')
        .set('X-Auth-Client', 'web');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(BODY_WITHOUT_REFRESH);
      expect(response.body).not.toHaveProperty('refreshToken');
      const cookie = refreshCookie(response.headers);
      expect(cookie?.[0]).toBe(`refresh_token=${REFRESH}`);
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');
      expect(cookie).toContain('Path=/auth');
      expect(cookie).toContain('Max-Age=2592000');
      expect(cookie).not.toContain('Secure');
    });

    it('REQ-13-1: Max-Age follows refreshTokenTtlDays (7 days = 604800 s)', async () => {
      config = { ...config, refreshTokenTtlDays: 7 };

      const response = await request(app.getHttpServer())
        .post('/transport/send')
        .set('X-Auth-Client', 'web');

      expect(response.status).toBe(200);
      expect(refreshCookie(response.headers)).toContain('Max-Age=604800');
    });

    it('REQ-13-1: the cookie is Secure when the config says so', async () => {
      config = { ...config, secureCookie: true };

      const response = await request(app.getHttpServer())
        .post('/transport/send')
        .set('X-Auth-Client', 'web');

      expect(response.status).toBe(200);
      expect(refreshCookie(response.headers)).toContain('Secure');
    });
  });

  describe('clearRefreshCookie', () => {
    it('REQ-13-6: clears refresh_token with Max-Age=0 and Path=/auth', async () => {
      const response = await request(app.getHttpServer()).post(
        '/transport/clear',
      );

      expect(response.status).toBe(204);
      const cookie = refreshCookie(response.headers);
      expect(cookie?.[0]).toBe('refresh_token=');
      expect(cookie).toContain('Max-Age=0');
      expect(cookie).toContain('Path=/auth');
    });
  });
});
