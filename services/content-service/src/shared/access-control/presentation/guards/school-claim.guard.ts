import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../../../../infrastructure/auth/jwt-verifier.service.js';
import { ORGANIZATION_CLIENT } from '../../domain/ports/organization-client.port.js';
import type { IOrganizationClient } from '../../domain/ports/organization-client.port.js';
import { CONTENT_SHARE_LOOKUP } from '../../domain/ports/content-share-lookup.port.js';
import type { IContentShareLookup } from '../../domain/ports/content-share-lookup.port.js';
import { OrganizationServiceUnavailableException } from '../../infrastructure/clients/organization-service-unavailable.exception.js';
import { AccessDeniedException } from '../exceptions/access-denied.exception.js';
import { isUuid } from '../utils/is-uuid.js';

/**
 * Who may create material in a school's name (plan 91, 1.8-228). `ownerSchoolId` arrives in the
 * body and was stored as sent, so anyone could file a course under any school — and a course of
 * the school opens the school's material placed in it. Allowed: the school's staff, and a
 * co-author of something the school owns, whose new lessons belong to the school's course.
 *
 * For the routes that create an entity: there is no entity for VisibilityGuard to check yet.
 * Guards run before validation, so a malformed id is left to the DTO, which answers 400.
 */
@Injectable()
export class SchoolClaimGuard implements CanActivate {
  constructor(
    @Inject(ORGANIZATION_CLIENT) private readonly orgClient: IOrganizationClient,
    @Inject(CONTENT_SHARE_LOOKUP) private readonly shares: IContentShareLookup,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user: AuthenticatedUser; body?: { ownerSchoolId?: unknown } }>();
    const schoolId = request.body?.ownerSchoolId;
    if (!isUuid(schoolId) || request.user.isPlatformAdmin) return true;

    const { userId } = request.user;
    let role: Awaited<ReturnType<IOrganizationClient['getMemberRole']>>;
    try {
      role = await this.orgClient.getMemberRole(userId, schoolId);
    } catch (err) {
      if (err instanceof OrganizationServiceUnavailableException) {
        throw new ServiceUnavailableException('Organization Service is temporarily unavailable');
      }
      throw err;
    }
    if (role !== null && role !== 'student') return true;
    if (await this.shares.hasEditShareInSchool(userId, schoolId)) return true;
    throw new AccessDeniedException('not_school_staff');
  }
}
