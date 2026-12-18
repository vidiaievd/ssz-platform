import 'reflect-metadata';
import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { OptionalAuth } from '../decorators/optional-auth.decorator.js';
import { Public } from '../decorators/public.decorator.js';
import type { JwtVerifierService } from '../../infrastructure/auth/jwt-verifier.service.js';

class Routes {
  @OptionalAuth() optional(): void {}
  @Public() open(): void {}
  closed(): void {}
}

function contextFor(handler: keyof Routes, authorization?: string) {
  const request: { headers: Record<string, string>; user?: unknown } = {
    headers: authorization ? { authorization } : {},
  };
  const context = {
    getHandler: () => Routes.prototype[handler],
    getClass: () => Routes,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { context, request };
}

function makeGuard(verify = jest.fn().mockReturnValue({ userId: 'u-1', roles: [] })) {
  return {
    guard: new JwtAuthGuard({ verify } as unknown as JwtVerifierService, new Reflector()),
    verify,
  };
}

describe('JwtAuthGuard', () => {
  it('refuses a route without a token', () => {
    const { guard } = makeGuard();
    expect(() => guard.canActivate(contextFor('closed').context)).toThrow(UnauthorizedException);
  });

  it('lets an anonymous caller through an @OptionalAuth() route with no user (1.8-156)', () => {
    const { guard, verify } = makeGuard();
    const { context, request } = contextFor('optional');

    expect(guard.canActivate(context)).toBe(true);
    expect(request.user).toBeUndefined();
    expect(verify).not.toHaveBeenCalled();
  });

  it('still verifies a token sent to an @OptionalAuth() route', () => {
    const { guard, verify } = makeGuard();
    const { context, request } = contextFor('optional', 'Bearer t-1');

    guard.canActivate(context);

    expect(verify).toHaveBeenCalledWith('t-1');
    expect(request.user).toEqual({ userId: 'u-1', roles: [] });
  });

  it('a bad token on an @OptionalAuth() route is still 401', () => {
    const verify = jest.fn(() => {
      throw new UnauthorizedException('bad');
    });
    const { guard } = makeGuard(verify);

    expect(() => guard.canActivate(contextFor('optional', 'Bearer x').context)).toThrow(
      UnauthorizedException,
    );
  });

  it('@Public() skips the token entirely', () => {
    const { guard } = makeGuard();
    expect(guard.canActivate(contextFor('open').context)).toBe(true);
  });
});
