import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { notImplemented } from '../../common/not-implemented';
import { TokenService } from './token.service';

/**
 * PBI-4: requires `Authorization: Bearer <access token>`. Missing header gives
 * 401 AUTH_REQUIRED; otherwise the TokenService code (AUTH_TOKEN_EXPIRED,
 * AUTH_TOKEN_INVALID). On success sets `request.principal`.
 */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(private readonly tokens: TokenService) {}

  canActivate(context: ExecutionContext): Promise<boolean> {
    return Promise.resolve(notImplemented(context, this.tokens));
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

  canActivate(context: ExecutionContext): Promise<boolean> {
    return Promise.resolve(notImplemented(context, this.tokens));
  }
}
