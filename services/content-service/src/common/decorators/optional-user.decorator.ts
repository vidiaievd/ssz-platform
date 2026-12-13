import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../../infrastructure/auth/jwt-verifier.service.js';

/**
 * The verified caller on an `@OptionalAuth()` route, or `null` when nobody signed in.
 * The type says what `@CurrentUser()` hides there: the user may be absent.
 */
export const OptionalUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | null => {
    const request = ctx.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    return request.user ?? null;
  },
);
