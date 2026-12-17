import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthenticatedRequest, AuthPrincipal } from './auth.interface';

/** The principal set by an access-token guard, or null when there is none. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthPrincipal | null =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().principal ?? null,
);
