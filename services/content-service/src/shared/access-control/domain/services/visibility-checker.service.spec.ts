import { isStaffGrant, VisibilityCheckerService } from './visibility-checker.service.js';
import { Visibility } from '../../../../modules/container/domain/value-objects/visibility.vo.js';
import { AccessTier } from '../../../../modules/container/domain/value-objects/access-tier.vo.js';
import { TaggableEntityType } from '../types/taggable-entity-type.js';
import type { AccessibleEntity } from '../types/accessible-entity.js';
import type { AuthenticatedUser } from '../../../../infrastructure/auth/jwt-verifier.service.js';
import type { IOrganizationClient } from '../ports/organization-client.port.js';
import type { IContentShareLookup } from '../ports/content-share-lookup.port.js';
import type { IEntitlementLookup } from '../ports/entitlement-lookup.port.js';
import type { ISchoolLearnerLookup } from '../ports/school-learner-lookup.port.js';

// ── Fixtures ───────────────────────────────────────────────────────────────────

const OWNER_ID = 'owner-user';
const OTHER_ID = 'other-user';
const SCHOOL_ID = 'school-1';

function makeEntity(overrides: Partial<AccessibleEntity> = {}): AccessibleEntity {
  return {
    id: 'entity-1',
    entityType: TaggableEntityType.CONTAINER,
    ownerUserId: OWNER_ID,
    ownerSchoolId: null,
    visibility: Visibility.PUBLIC,
    deletedAt: null,
    accessTier: AccessTier.PUBLIC_FREE,
    ...overrides,
  };
}

function makeUser(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    userId: OTHER_ID,
    isPlatformAdmin: false,
    roles: [],
    ...overrides,
  };
}

function makeService(mocks?: {
  getMemberRole?: jest.Mock;
  getSchoolStatus?: jest.Mock;
  hasActiveShare?: jest.Mock;
  hasActiveEditShare?: jest.Mock;
  hasActiveEntitlement?: jest.Mock;
  wasSchoolLearner?: jest.Mock;
}): VisibilityCheckerService {
  const orgClient: IOrganizationClient = {
    getMemberRole: mocks?.getMemberRole ?? jest.fn().mockResolvedValue(null),
    getSchoolStatus: mocks?.getSchoolStatus ?? jest.fn().mockResolvedValue('active'),
    getCourseTeachers: jest.fn().mockResolvedValue([]),
    getSchoolReviewSettings: jest.fn().mockResolvedValue(null),
    getSchoolReviewAiPolicy: jest.fn().mockResolvedValue(null),
  };
  const shareLookup: IContentShareLookup = {
    hasActiveShare: mocks?.hasActiveShare ?? jest.fn().mockResolvedValue(false),
    hasActiveEditShare: mocks?.hasActiveEditShare ?? jest.fn().mockResolvedValue(false),
    hasEditShareInSchool: jest.fn().mockResolvedValue(false),
  };
  const entitlementLookup: IEntitlementLookup = {
    hasActiveEntitlement: mocks?.hasActiveEntitlement ?? jest.fn().mockResolvedValue(false),
  };
  const schoolLearners: ISchoolLearnerLookup = {
    wasSchoolLearner: mocks?.wasSchoolLearner ?? jest.fn().mockResolvedValue(false),
  };
  return new VisibilityCheckerService(orgClient, shareLookup, entitlementLookup, schoolLearners);
}

// ── Tests ──────────────────────────────────────────────────────────────────────

describe('VisibilityCheckerService', () => {
  // Plan 90, Q11: a closed or purged school's material stays readable to its former learners.
  describe('a former learner of a school that is gone', () => {
    const privateEntity = (overrides: Partial<AccessibleEntity> = {}) =>
      makeEntity({
        ownerSchoolId: SCHOOL_ID,
        visibility: Visibility.SCHOOL_PRIVATE,
        accessTier: AccessTier.FREE_WITHIN_SCHOOL,
        ...overrides,
      });

    it.each(['closed', 'purged'])('reads school_private material of a %s school', async (status) => {
      const wasSchoolLearner = jest.fn().mockResolvedValue(true);
      const svc = makeService({
        getSchoolStatus: jest.fn().mockResolvedValue(status),
        wasSchoolLearner,
      });
      const result = await svc.canAccess(makeUser(), privateEntity(), 'view');
      expect(result).toEqual({ allowed: true, reason: 'former_school_learner' });
      expect(isStaffGrant(result)).toBe(false);
      expect(wasSchoolLearner).toHaveBeenCalledWith(OTHER_ID, SCHOOL_ID);
    });

    it('reads a lesson as well as a course: the rule is by school, not by enrolment', async () => {
      const svc = makeService({
        getSchoolStatus: jest.fn().mockResolvedValue('purged'),
        wasSchoolLearner: jest.fn().mockResolvedValue(true),
      });
      const lesson = privateEntity({ entityType: TaggableEntityType.LESSON, accessTier: undefined });
      const result = await svc.canAccess(makeUser(), lesson, 'view');
      expect(result).toEqual({ allowed: true, reason: 'former_school_learner' });
    });

    it('refuses someone who never studied in the school', async () => {
      const svc = makeService({ getSchoolStatus: jest.fn().mockResolvedValue('closed') });
      const result = await svc.canAccess(makeUser(), privateEntity(), 'view');
      expect(result).toEqual({ allowed: false, reason: 'private' });
    });

    it('never lets a former learner enrol or edit', async () => {
      const svc = makeService({
        getSchoolStatus: jest.fn().mockResolvedValue('closed'),
        wasSchoolLearner: jest.fn().mockResolvedValue(true),
      });
      expect((await svc.canAccess(makeUser(), privateEntity(), 'enroll')).allowed).toBe(false);
      expect((await svc.canAccess(makeUser(), privateEntity(), 'edit')).allowed).toBe(false);
    });

    it.each(['active', 'suspended'])('does not ask learning while the school is %s', async (status) => {
      const wasSchoolLearner = jest.fn().mockResolvedValue(true);
      const svc = makeService({ getSchoolStatus: jest.fn().mockResolvedValue(status), wasSchoolLearner });
      const result = await svc.canAccess(makeUser(), privateEntity(), 'view');
      expect(result.allowed).toBe(false);
      expect(wasSchoolLearner).not.toHaveBeenCalled();
    });

    it.each([Visibility.PRIVATE, Visibility.SHARED])(
      'keeps %s material closed: a learner never read it while the school was active',
      async (visibility) => {
        const wasSchoolLearner = jest.fn().mockResolvedValue(true);
        const svc = makeService({ getSchoolStatus: jest.fn().mockResolvedValue('purged'), wasSchoolLearner });
        const result = await svc.canAccess(makeUser(), privateEntity({ visibility }), 'view');
        expect(result.allowed).toBe(false);
        expect(wasSchoolLearner).not.toHaveBeenCalled();
      },
    );

    it('keeps soft-deleted material closed', async () => {
      const wasSchoolLearner = jest.fn().mockResolvedValue(true);
      const svc = makeService({ getSchoolStatus: jest.fn().mockResolvedValue('purged'), wasSchoolLearner });
      const result = await svc.canAccess(makeUser(), privateEntity({ deletedAt: new Date() }), 'view');
      expect(result).toEqual({ allowed: false, reason: 'soft_deleted' });
      expect(wasSchoolLearner).not.toHaveBeenCalled();
    });

    it('fails closed when learning cannot answer', async () => {
      const svc = makeService({
        getSchoolStatus: jest.fn().mockResolvedValue('closed'),
        wasSchoolLearner: jest.fn().mockRejectedValue(new Error('down')),
      });
      const result = await svc.canAccess(makeUser(), privateEntity(), 'view');
      expect(result).toEqual({ allowed: false, reason: 'private' });
    });

    it('fails closed when the school status cannot be read', async () => {
      const wasSchoolLearner = jest.fn().mockResolvedValue(true);
      const svc = makeService({
        getSchoolStatus: jest.fn().mockRejectedValue(new Error('down')),
        wasSchoolLearner,
      });
      const result = await svc.canAccess(makeUser(), privateEntity(), 'view');
      expect(result.allowed).toBe(false);
      expect(wasSchoolLearner).not.toHaveBeenCalled();
    });
  });

  // Plan 90, phase 5, step 7: a school that is not active is read only.
  describe('a school that is not active', () => {
    const schoolEntity = () => makeEntity({ ownerSchoolId: SCHOOL_ID, ownerUserId: OWNER_ID });

    it.each(['suspended', 'closed', 'purged'])(
      'refuses an edit of its material, even by the author, when it is %s',
      async (status) => {
        const svc = makeService({ getSchoolStatus: jest.fn().mockResolvedValue(status) });
        const result = await svc.canAccess(makeUser({ userId: OWNER_ID }), schoolEntity(), 'edit');
        expect(result).toEqual({ allowed: false, reason: 'school_not_active' });
      },
    );

    it('refuses a co-author and a content admin alike', async () => {
      const svc = makeService({
        getSchoolStatus: jest.fn().mockResolvedValue('suspended'),
        getMemberRole: jest.fn().mockResolvedValue('content_admin'),
        hasActiveEditShare: jest.fn().mockResolvedValue(true),
      });
      expect((await svc.canAccess(makeUser(), schoolEntity(), 'edit')).reason).toBe('school_not_active');
    });

    it('still lets everyone read it and a platform admin edit it', async () => {
      const svc = makeService({ getSchoolStatus: jest.fn().mockResolvedValue('suspended'), getMemberRole: jest.fn().mockResolvedValue('teacher') });
      expect((await svc.canAccess(makeUser(), schoolEntity(), 'view')).allowed).toBe(true);
      expect((await svc.canAccess(makeUser({ isPlatformAdmin: true }), schoolEntity(), 'edit')).allowed).toBe(true);
    });

    it('does not ask about a personal course, and lets an edit through when the status cannot be read', async () => {
      const getSchoolStatus = jest.fn().mockRejectedValue(new Error('down'));
      const svc = makeService({ getSchoolStatus });
      expect((await svc.canAccess(makeUser({ userId: OWNER_ID }), makeEntity(), 'edit')).allowed).toBe(true);
      expect(getSchoolStatus).not.toHaveBeenCalled();
      expect((await svc.canAccess(makeUser({ userId: OWNER_ID }), schoolEntity(), 'edit')).allowed).toBe(true);
    });
  });

  // 1. Soft-deleted, owner, view → ALLOWED
  it('allows owner to view soft-deleted entity', async () => {
    const svc = makeService();
    const entity = makeEntity({ deletedAt: new Date(), ownerUserId: OTHER_ID });
    const user = makeUser({ userId: OTHER_ID });
    const result = await svc.canAccess(user, entity, 'view');
    expect(result.allowed).toBe(true);
  });

  // 2. Soft-deleted, non-owner, view → DENIED
  it('denies non-owner viewing a soft-deleted entity', async () => {
    const svc = makeService();
    const entity = makeEntity({ deletedAt: new Date() });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'view');
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('soft_deleted');
  });

  // 3. Soft-deleted, platform admin, view → ALLOWED
  it('allows platform admin to view soft-deleted entity', async () => {
    const svc = makeService();
    const entity = makeEntity({ deletedAt: new Date() });
    const user = makeUser({ isPlatformAdmin: true });
    const result = await svc.canAccess(user, entity, 'view');
    expect(result.allowed).toBe(true);
  });

  // 4. Soft-deleted, owner, edit → DENIED
  it('denies owner editing a soft-deleted entity', async () => {
    const svc = makeService();
    const entity = makeEntity({ deletedAt: new Date(), ownerUserId: OTHER_ID });
    const user = makeUser({ userId: OTHER_ID });
    const result = await svc.canAccess(user, entity, 'edit');
    expect(result.allowed).toBe(false);
  });

  // 5. Platform admin, any action → ALLOWED
  it('allows platform admin full access on live entity', async () => {
    const svc = makeService();
    const entity = makeEntity({ visibility: Visibility.PRIVATE });
    const user = makeUser({ isPlatformAdmin: true });
    for (const action of ['view', 'edit'] as const) {
      const result = await svc.canAccess(user, entity, action);
      expect(result.allowed).toBe(true);
    }
  });

  // 6. Owner, any action → ALLOWED
  it('allows owner full access on their own entity', async () => {
    const svc = makeService();
    const entity = makeEntity({ ownerUserId: OTHER_ID, visibility: Visibility.PRIVATE });
    const user = makeUser({ userId: OTHER_ID });
    for (const action of ['view', 'edit'] as const) {
      const result = await svc.canAccess(user, entity, action);
      expect(result.allowed).toBe(true);
    }
  });

  // 6b. Co-author with active EDIT share, edit on private (no school) entity → ALLOWED
  it('allows a co-author with an active EDIT share to edit a private entity', async () => {
    const hasActiveEditShare = jest.fn().mockResolvedValue(true);
    const svc = makeService({ hasActiveEditShare });
    const entity = makeEntity({ visibility: Visibility.PRIVATE });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'edit');
    expect(result.allowed).toBe(true);
    expect(result.reason).toBe('co_author_edit');
  });

  // 6c. Co-author with active EDIT share bypasses school role checks entirely
  it('allows a co-author with an active EDIT share to edit school-owned content without school membership', async () => {
    const getMemberRole = jest.fn().mockResolvedValue(null);
    const hasActiveEditShare = jest.fn().mockResolvedValue(true);
    const svc = makeService({ getMemberRole, hasActiveEditShare });
    const entity = makeEntity({ ownerSchoolId: SCHOOL_ID, visibility: Visibility.SCHOOL_PRIVATE });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'edit');
    expect(result.allowed).toBe(true);
    expect(result.reason).toBe('co_author_edit');
    expect(getMemberRole).not.toHaveBeenCalled();
  });

  // 6d. READ-only share (no EDIT) does not grant edit access
  it('denies edit for a user with only a view-level share', async () => {
    const hasActiveShare = jest.fn().mockResolvedValue(true);
    const hasActiveEditShare = jest.fn().mockResolvedValue(false);
    const svc = makeService({ hasActiveShare, hasActiveEditShare });
    const entity = makeEntity({ visibility: Visibility.SHARED });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'edit');
    expect(result.allowed).toBe(false);
  });

  // 6e. Whoever may edit may also look: a co-author outside the owning school
  it('lets a co-author with an EDIT share view school content they are not a member of', async () => {
    const getMemberRole = jest.fn().mockResolvedValue(null);
    const hasActiveEditShare = jest.fn().mockResolvedValue(true);
    const svc = makeService({ getMemberRole, hasActiveEditShare });
    const entity = makeEntity({ ownerSchoolId: SCHOOL_ID, visibility: Visibility.SCHOOL_PRIVATE });
    const result = await svc.canAccess(makeUser(), entity, 'view');
    expect(result).toEqual({ allowed: true, reason: 'co_author_edit' });
  });

  // 6f. The edit-share lookup is a fallback, not a toll on every learner's view
  it('does not look up an edit share when the view is already allowed', async () => {
    const hasActiveEditShare = jest.fn().mockResolvedValue(true);
    const svc = makeService({ hasActiveEditShare });
    const result = await svc.canAccess(makeUser(), makeEntity(), 'view');
    expect(result.reason).toBe('public');
    expect(hasActiveEditShare).not.toHaveBeenCalled();
  });

  // 6g. A refused view stays refused without an edit share
  it('still refuses a private view when there is no edit share', async () => {
    const svc = makeService();
    const entity = makeEntity({ visibility: Visibility.PRIVATE });
    const result = await svc.canAccess(makeUser(), entity, 'view');
    expect(result.allowed).toBe(false);
  });

  // 7. School content, content_admin, edit → ALLOWED
  it('allows school content_admin to edit school entity', async () => {
    const getMemberRole = jest.fn().mockResolvedValue('content_admin');
    const svc = makeService({ getMemberRole });
    const entity = makeEntity({ ownerSchoolId: SCHOOL_ID });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'edit');
    expect(result.allowed).toBe(true);
    expect(result.reason).toBe('school_editor');
  });

  // 8. School content, teacher, edit → DENIED
  it('denies teacher editing school entity', async () => {
    const getMemberRole = jest.fn().mockResolvedValue('teacher');
    const svc = makeService({ getMemberRole });
    const entity = makeEntity({ ownerSchoolId: SCHOOL_ID });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'edit');
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('insufficient_school_role');
  });

  // 9. School content, teacher, view → ALLOWED
  it('allows teacher to view school entity', async () => {
    const getMemberRole = jest.fn().mockResolvedValue('teacher');
    const svc = makeService({ getMemberRole });
    const entity = makeEntity({ ownerSchoolId: SCHOOL_ID, visibility: Visibility.SCHOOL_PRIVATE });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'view');
    expect(result.allowed).toBe(true);
  });

  // 10. School content, student, school_private, view → ALLOWED
  it('allows school student to view school_private entity', async () => {
    const getMemberRole = jest.fn().mockResolvedValue('student');
    const svc = makeService({ getMemberRole });
    const entity = makeEntity({ ownerSchoolId: SCHOOL_ID, visibility: Visibility.SCHOOL_PRIVATE });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'view');
    expect(result.allowed).toBe(true);
  });

  // 11. School content, non-member, public, view → ALLOWED
  it('allows non-member to view public school entity', async () => {
    const getMemberRole = jest.fn().mockResolvedValue(null);
    const svc = makeService({ getMemberRole });
    const entity = makeEntity({
      ownerSchoolId: SCHOOL_ID,
      visibility: Visibility.PUBLIC,
      accessTier: AccessTier.PUBLIC_FREE,
    });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'view');
    expect(result.allowed).toBe(true);
  });

  // 12. public + public_free, enroll → ALLOWED
  it('allows enroll on public/public_free container', async () => {
    const svc = makeService();
    const entity = makeEntity({
      visibility: Visibility.PUBLIC,
      accessTier: AccessTier.PUBLIC_FREE,
    });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'enroll');
    expect(result.allowed).toBe(true);
    expect(result.reason).toBe('public_free');
  });

  // 13. public + public_paid + no entitlement → DENIED
  it('denies enroll on public_paid without entitlement', async () => {
    const hasActiveEntitlement = jest.fn().mockResolvedValue(false);
    const svc = makeService({ hasActiveEntitlement });
    const entity = makeEntity({
      visibility: Visibility.PUBLIC,
      accessTier: AccessTier.PUBLIC_PAID,
    });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'enroll');
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('no_entitlement');
  });

  // 14. public + public_paid + active entitlement → ALLOWED
  it('allows enroll on public_paid with active entitlement', async () => {
    const hasActiveEntitlement = jest.fn().mockResolvedValue(true);
    const svc = makeService({ hasActiveEntitlement });
    const entity = makeEntity({
      visibility: Visibility.PUBLIC,
      accessTier: AccessTier.PUBLIC_PAID,
    });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'enroll');
    expect(result.allowed).toBe(true);
    expect(result.reason).toBe('active_entitlement');
  });

  // 15. free_within_school + school member → ALLOWED
  it('allows enroll on free_within_school for a school member', async () => {
    const getMemberRole = jest.fn().mockResolvedValue('student');
    const svc = makeService({ getMemberRole });
    const entity = makeEntity({
      ownerSchoolId: SCHOOL_ID,
      visibility: Visibility.PUBLIC,
      accessTier: AccessTier.FREE_WITHIN_SCHOOL,
    });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'enroll');
    expect(result.allowed).toBe(true);
    expect(result.reason).toBe('free_within_school_member');
  });

  // 16. free_within_school + non-member → DENIED
  it('denies enroll on free_within_school for a non-member', async () => {
    const getMemberRole = jest.fn().mockResolvedValue(null);
    const svc = makeService({ getMemberRole });
    const entity = makeEntity({
      ownerSchoolId: SCHOOL_ID,
      visibility: Visibility.PUBLIC,
      accessTier: AccessTier.FREE_WITHIN_SCHOOL,
    });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'enroll');
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('no_school_membership');
  });

  // 17. shared + active share → ALLOWED
  it('allows view on shared entity with active share', async () => {
    const hasActiveShare = jest.fn().mockResolvedValue(true);
    const svc = makeService({ hasActiveShare });
    const entity = makeEntity({ visibility: Visibility.SHARED });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'view');
    expect(result.allowed).toBe(true);
    expect(result.reason).toBe('active_share');
  });

  // 18. shared + no share → DENIED
  it('denies view on shared entity with no active share', async () => {
    const hasActiveShare = jest.fn().mockResolvedValue(false);
    const svc = makeService({ hasActiveShare });
    const entity = makeEntity({ visibility: Visibility.SHARED });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'view');
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('no_active_share');
  });

  // 19. shared + expired share (share lookup returns false) → DENIED
  it('denies view on shared entity when share is expired', async () => {
    const hasActiveShare = jest.fn().mockResolvedValue(false);
    const svc = makeService({ hasActiveShare });
    const entity = makeEntity({ visibility: Visibility.SHARED });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'view');
    expect(result.allowed).toBe(false);
  });

  // 20. private + non-owner → DENIED
  it('denies non-owner viewing a private entity', async () => {
    const svc = makeService();
    const entity = makeEntity({ visibility: Visibility.PRIVATE });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'view');
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('private');
  });

  // 21. assigned_only + non-owner → DENIED
  it('denies enroll on assigned_only container for non-owner', async () => {
    const svc = makeService();
    const entity = makeEntity({
      visibility: Visibility.PUBLIC,
      accessTier: AccessTier.ASSIGNED_ONLY,
    });
    const user = makeUser();
    const result = await svc.canAccess(user, entity, 'enroll');
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('assigned_only');
  });

  // Guard: enroll on non-container throws developer error
  it('throws when action=enroll is applied to a non-container entity', async () => {
    const svc = makeService();
    const entity = makeEntity({ entityType: TaggableEntityType.LESSON });
    const user = makeUser();
    await expect(svc.canAccess(user, entity, 'enroll')).rejects.toThrow(
      "action='enroll' is only valid for CONTAINER",
    );
  });
});

describe('isStaffGrant', () => {
  it.each(['platform_admin', 'owner', 'co_author_edit', 'school_member', 'active_share'])(
    'counts %s as staff',
    (reason) => {
      expect(isStaffGrant({ allowed: true, reason })).toBe(true);
    },
  );

  it.each(['public', 'school_student_view'])('counts %s as a learner', (reason) => {
    expect(isStaffGrant({ allowed: true, reason })).toBe(false);
  });

  it('never counts a refusal as staff, whatever its reason', () => {
    expect(isStaffGrant({ allowed: false, reason: 'owner' })).toBe(false);
  });
});
