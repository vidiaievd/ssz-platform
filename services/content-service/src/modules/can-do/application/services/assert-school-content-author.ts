import { ForbiddenException } from '@nestjs/common';
import type { IOrganizationClient } from '../../../../shared/access-control/domain/ports/organization-client.port.js';

/** A school's own material is written by its owner or content admin, as school tags are. */
export async function assertSchoolContentAuthor(
  organizations: IOrganizationClient,
  user: { userId: string; isPlatformAdmin: boolean },
  schoolId: string,
): Promise<void> {
  if (user.isPlatformAdmin) return;
  const role = await organizations.getMemberRole(user.userId, schoolId);
  if (role !== 'owner' && role !== 'content_admin') {
    throw new ForbiddenException('This requires the owner or content_admin role of the school');
  }
}
