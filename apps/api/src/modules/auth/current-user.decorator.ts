import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { notImplemented } from '../../common/not-implemented';
import type { AuthPrincipal } from './auth.interface';

/** The principal set by an access-token guard, or null when there is none. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthPrincipal | null =>
    notImplemented(context),
);
