import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { authError } from './auth-errors';
import type { AuthenticatedRequest } from './auth.interface';
import { TokenService } from './token.service';

const BEARER = 'Bearer ';

/**
 * Verifies the Bearer access token of the request, if it has an Authorization
 * header, and stores its principal on the request. Returns false when there is
 * no header; throws AUTH_TOKEN_EXPIRED or AUTH_TOKEN_INVALID for a bad token.
 */
const authenticate = async (
  context: ExecutionContext,
  tokens: TokenService,
): Promise<boolean> => {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  const header = request.get('authorization');
  if (header === undefined) {
    return false;
  }
  const check = await tokens.verifyAccessToken(
    header.startsWith(BEARER) ? header.slice(BEARER.length) : '',
  );
  if (!check.ok) {
    throw authError(check.code);
  }
  request.principal = check.principal;
  return true;
};

/**
 * REQ-13-4: requires `Authorization: Bearer <access token>`. Missing header gives
 * 401 AUTH_REQUIRED; otherwise the TokenService code (AUTH_TOKEN_EXPIRED,
 * AUTH_TOKEN_INVALID). On success sets `request.principal`.
 */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(private readonly tokens: TokenService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!(await authenticate(context, this.tokens))) {
      throw authError('AUTH_REQUIRED');
    }
    return true;
  }
}

/**
 * Same checks as AccessTokenGuard, but a request without an Authorization
 * header passes with no principal (used by `POST /auth/google`, where a guest
 * may send its token to keep its data).
 */
@Injectable()
export class OptionalAccessTokenGuard implements CanActivate {
  constructor(private readonly tokens: TokenService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    await authenticate(context, this.tokens);
    return true;
  }
}
