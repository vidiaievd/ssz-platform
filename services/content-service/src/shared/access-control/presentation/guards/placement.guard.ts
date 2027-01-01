import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../../../../infrastructure/auth/jwt-verifier.service.js';
import { VisibilityCheckerService } from '../../domain/services/visibility-checker.service.js';
import { EntityResolverRegistry } from '../../infrastructure/registry/entity-resolver-registry.js';
import { OrganizationServiceUnavailableException } from '../../infrastructure/clients/organization-service-unavailable.exception.js';
import {
  PLACED_MATERIAL_KEY,
  type PlacedMaterialReader,
} from '../decorators/places-material.decorator.js';
import { AccessDeniedException } from '../exceptions/access-denied.exception.js';
import { isUuid } from '../utils/is-uuid.js';

/**
 * Material may be placed only by someone who may see it (plan 91, 1.8-228). Editing the course
 * was the only thing asked, so any id could be put into one's own course — and a course opens
 * what it holds to its readers. Runs after VisibilityGuard, which checks the receiving side.
 *
 * A malformed id is left to the DTO (400) and an unknown one to the handler, as before.
 */
@Injectable()
export class PlacementGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly checker: VisibilityCheckerService,
    private readonly registry: EntityResolverRegistry,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const read = this.reflector.get<PlacedMaterialReader | undefined>(
      PLACED_MATERIAL_KEY,
      context.getHandler(),
    );
    if (!read) return true;

    const request = context.switchToHttp().getRequest<Request & { user: AuthenticatedUser }>();
    const placed = read({
      params: request.params,
      body: (request.body ?? {}) as Record<string, unknown>,
    });

    for (const { type, id } of placed) {
      if (type === undefined || !isUuid(id)) continue;
      const entity = await this.registry.resolve(type, id);
      if (!entity) continue;
      try {
        const decision = await this.checker.canAccess(request.user, entity, 'view');
        if (!decision.allowed) throw new AccessDeniedException('material_not_visible');
      } catch (err) {
        if (err instanceof OrganizationServiceUnavailableException) {
          throw new ServiceUnavailableException('Organization Service is temporarily unavailable');
        }
        throw err;
      }
    }
    return true;
  }
}
