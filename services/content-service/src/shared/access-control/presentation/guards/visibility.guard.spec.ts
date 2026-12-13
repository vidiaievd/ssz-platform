import 'reflect-metadata';
import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { VisibilityGuard } from './visibility.guard.js';
import { RequireAccess } from '../decorators/require-access.decorator.js';
import { OptionalAuth } from '../../../../common/decorators/optional-auth.decorator.js';
import { TaggableEntityType } from '../../domain/types/taggable-entity-type.js';
import type { VisibilityCheckerService } from '../../domain/services/visibility-checker.service.js';
import type { EntityResolverRegistry } from '../../infrastructure/registry/entity-resolver-registry.js';

const ON_CONTAINER = { entityType: TaggableEntityType.CONTAINER } as const;

class Routes {
  @OptionalAuth() @RequireAccess('view', ON_CONTAINER) optionalView(): void {}
  @OptionalAuth() @RequireAccess('edit', ON_CONTAINER) optionalEdit(): void {}
  @RequireAccess('view', ON_CONTAINER) view(): void {}
}

function contextFor(handler: keyof Routes, user?: unknown) {
  return {
    getHandler: () => Routes.prototype[handler],
    getClass: () => Routes,
    switchToHttp: () => ({ getRequest: () => ({ user, params: { id: 'c-1' } }) }),
  } as unknown as ExecutionContext;
}

function makeGuard() {
  const resolve = jest.fn().mockResolvedValue({ id: 'c-1' });
  const canAccess = jest.fn().mockResolvedValue({ allowed: true });
  const guard = new VisibilityGuard(
    new Reflector(),
    { canAccess } as unknown as VisibilityCheckerService,
    { resolve } as unknown as EntityResolverRegistry,
  );
  return { guard, resolve, canAccess };
}

describe('VisibilityGuard — nobody signed in (plan 91, 1.8-156)', () => {
  it('lets a view through on an @OptionalAuth() route — the handler decides', async () => {
    const { guard, resolve, canAccess } = makeGuard();

    await expect(guard.canActivate(contextFor('optionalView'))).resolves.toBe(true);
    expect(resolve).not.toHaveBeenCalled();
    expect(canAccess).not.toHaveBeenCalled();
  });

  it('refuses anything but a view, even on an @OptionalAuth() route', async () => {
    const { guard } = makeGuard();

    await expect(guard.canActivate(contextFor('optionalEdit'))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('refuses a route without @OptionalAuth()', async () => {
    const { guard } = makeGuard();

    await expect(guard.canActivate(contextFor('view'))).rejects.toThrow(UnauthorizedException);
  });

  it('a signed-in caller is checked as before', async () => {
    const { guard, canAccess } = makeGuard();

    await expect(guard.canActivate(contextFor('optionalView', { userId: 'u-1' }))).resolves.toBe(
      true,
    );
    expect(canAccess).toHaveBeenCalledWith({ userId: 'u-1' }, { id: 'c-1' }, 'view');
  });
});
