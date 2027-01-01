import 'reflect-metadata';
import { ServiceUnavailableException, type ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants.js';
import { SchoolClaimGuard } from './school-claim.guard.js';
import { AccessDeniedException } from '../exceptions/access-denied.exception.js';
import { OrganizationServiceUnavailableException } from '../../infrastructure/clients/organization-service-unavailable.exception.js';
import type { IOrganizationClient } from '../../domain/ports/organization-client.port.js';
import type { IContentShareLookup } from '../../domain/ports/content-share-lookup.port.js';
import { ContainerController } from '../../../../modules/container/presentation/controllers/container.controller.js';
import { ExerciseController } from '../../../../modules/exercise/presentation/controllers/exercise.controller.js';
import { GrammarRuleController } from '../../../../modules/grammar-rule/presentation/controllers/grammar-rule.controller.js';
import { LessonController } from '../../../../modules/lesson/presentation/controllers/lesson.controller.js';
import { VocabularyListController } from '../../../../modules/vocabulary/presentation/controllers/vocabulary-list.controller.js';

const SCHOOL = 'cccccccc-0000-4000-8000-000000000003';

function setUp(role: string | null | Error, coAuthor = false) {
  const getMemberRole = jest.fn(() =>
    role instanceof Error ? Promise.reject(role) : Promise.resolve(role),
  );
  const hasEditShareInSchool = jest.fn().mockResolvedValue(coAuthor);
  const guard = new SchoolClaimGuard(
    { getMemberRole } as unknown as IOrganizationClient,
    { hasEditShareInSchool } as unknown as IContentShareLookup,
  );
  const ask = (body: unknown, isPlatformAdmin = false) =>
    guard.canActivate({
      switchToHttp: () => ({
        getRequest: () => ({ body, user: { userId: 'u-1', roles: [], isPlatformAdmin } }),
      }),
    } as unknown as ExecutionContext);
  return { ask, getMemberRole, hasEditShareInSchool };
}

// Plan 91, 1.8-228: `ownerSchoolId` was stored as sent.
describe('SchoolClaimGuard', () => {
  it.each(['owner', 'admin', 'content_admin', 'teacher'])('lets a school %s create for it', async (role) => {
    const { ask, getMemberRole } = setUp(role);
    await expect(ask({ ownerSchoolId: SCHOOL })).resolves.toBe(true);
    expect(getMemberRole).toHaveBeenCalledWith('u-1', SCHOOL);
  });

  it.each([null, 'student'])('refuses a caller whose role is %s', async (role) => {
    const { ask } = setUp(role);
    await expect(ask({ ownerSchoolId: SCHOOL })).rejects.toThrow(AccessDeniedException);
  });

  it("lets an outside co-author add to the school's course", async () => {
    const { ask, hasEditShareInSchool } = setUp(null, true);
    await expect(ask({ ownerSchoolId: SCHOOL })).resolves.toBe(true);
    expect(hasEditShareInSchool).toHaveBeenCalledWith('u-1', SCHOOL);
  });

  it('asks nobody about personal material, a malformed id or a platform admin', async () => {
    const { ask, getMemberRole } = setUp(null);
    await expect(ask({})).resolves.toBe(true);
    await expect(ask(undefined)).resolves.toBe(true);
    await expect(ask({ ownerSchoolId: 'nonsense' })).resolves.toBe(true);
    await expect(ask({ ownerSchoolId: SCHOOL }, true)).resolves.toBe(true);
    expect(getMemberRole).not.toHaveBeenCalled();
  });

  it('answers 503 when the role cannot be read', async () => {
    const { ask } = setUp(new OrganizationServiceUnavailableException());
    await expect(ask({ ownerSchoolId: SCHOOL })).rejects.toThrow(ServiceUnavailableException);
  });

  it.each([
    ['containers', ContainerController.prototype.create],
    ['exercises', ExerciseController.prototype.create],
    ['grammar rules', GrammarRuleController.prototype.create],
    ['lessons', LessonController.prototype.createLesson],
    ['vocabulary lists', VocabularyListController.prototype.create],
  ])('guards the creation of %s', (_name, handler) => {
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(SchoolClaimGuard);
  });
});
