import { SetMetadata } from '@nestjs/common';

export const IS_OPTIONAL_AUTH_KEY = 'isOptionalAuth';

/**
 * A route that answers a visitor who has not signed in as well as a signed-in user.
 *
 * With a token, JwtAuthGuard verifies it as everywhere (a bad token is still 401). Without
 * one, the request goes on with no `request.user`; VisibilityGuard then lets it through and
 * the handler alone decides what an anonymous caller may read (plan 91, 1.8-156 — the
 * public catalogue). Every handler under this mark must take `@OptionalUser()`, never
 * `@CurrentUser()`.
 */
export const OptionalAuth = () => SetMetadata(IS_OPTIONAL_AUTH_KEY, true);
