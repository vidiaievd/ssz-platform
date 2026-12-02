import type { School } from '../../domain/entities/school.entity.js';
import type { IProfileServicePort } from '../../../../shared/application/ports/profile-service.interface.js';

/**
 * The name a learner of a SOLO workspace knows their tutor by (plan 91, 1.8-49), or null —
 * for a school, for a tutor without a display name, and when profile-service cannot answer
 * (a notice is never worth failing the command for). The profile client falls back to the
 * user id when there is no display name; that is not a name to show.
 */
export async function soloTutorName(school: School, profiles: IProfileServicePort): Promise<string | null> {
  if (!school.isSolo) return null;
  try {
    const summary = await profiles.getProfileSummary(school.ownerId);
    const name = summary?.name?.trim();
    return name && name !== school.ownerId ? name : null;
  } catch {
    return null;
  }
}
