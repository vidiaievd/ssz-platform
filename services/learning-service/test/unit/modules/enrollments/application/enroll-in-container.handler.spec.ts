import { jest } from '@jest/globals';
import { EnrollInContainerHandler } from '../../../../../src/modules/enrollments/application/commands/enroll-in-container.handler.js';
import { EnrollInContainerCommand } from '../../../../../src/modules/enrollments/application/commands/enroll-in-container.command.js';
import {
  EnrollmentAlreadyExistsError,
  AccessDeniedForContainerError,
  ContentServiceUnavailableError,
  CourseObsoleteError,
  OrganizationServiceUnavailableError,
} from '../../../../../src/modules/enrollments/application/errors/enrollment-application.errors.js';
import { Result } from '../../../../../src/shared/kernel/result.js';
import { ContentClientError } from '../../../../../src/shared/application/ports/content-client.port.js';
import { OrganizationClientError } from '../../../../../src/shared/application/ports/organization-client.port.js';
import type { IEnrollmentRepository } from '../../../../../src/modules/enrollments/domain/repositories/enrollment.repository.interface.js';
import type { IContentClient } from '../../../../../src/shared/application/ports/content-client.port.js';
import type { IOrganizationClient } from '../../../../../src/shared/application/ports/organization-client.port.js';
import type { IEventPublisher } from '../../../../../src/shared/application/ports/event-publisher.port.js';
import type { IClock } from '../../../../../src/shared/application/ports/clock.port.js';
import { Enrollment } from '../../../../../src/modules/enrollments/domain/entities/enrollment.entity.js';

const USER_ID = 'aaaaaaaa-0000-4000-8000-000000000001';
const CONTAINER_ID = 'bbbbbbbb-0000-4000-8000-000000000002';
const SCHOOL_ID = 'cccccccc-0000-4000-8000-000000000003';
const NOW = new Date('2026-01-01T12:00:00Z');

// jest.fn typed as returning Promise<unknown> so mockResolvedValue accepts any value
const mockFn = () => jest.fn<() => Promise<unknown>>();

const OWNER_ID = 'dddddddd-0000-4000-8000-000000000004';
const LEARNER_WORKSPACE_ID = 'eeeeeeee-0000-4000-8000-000000000005';

const makeHandler = (overrides: Partial<{
  existingEnrollment: Enrollment | null;
  accessTier: string;
  maintenanceStatus: string;
  tierError: boolean;
  memberRole: string | null;
  orgError: boolean;
  learnerWorkspaceId: string | null;
  workspaceLookupError: boolean;
  ownerLookupError: boolean;
  ownerSchoolId: string | null;
  isVisible: boolean;
  visibilityError: boolean;
}> = {}) => {
  const {
    existingEnrollment = null,
    accessTier = 'PUBLIC_FREE',
    maintenanceStatus = 'maintained',
    tierError = false,
    memberRole = 'STUDENT',
    orgError = false,
    learnerWorkspaceId = LEARNER_WORKSPACE_ID,
    workspaceLookupError = false,
    ownerLookupError = false,
    ownerSchoolId = SCHOOL_ID,
    isVisible = true,
    visibilityError = false,
  } = overrides;

  const repo = {
    findById: jest.fn(),
    findByUserAndContainer: mockFn().mockResolvedValue(existingEnrollment),
    findByUser: jest.fn(),
    save: mockFn().mockResolvedValue(undefined),
    softDelete: jest.fn(),
  } as unknown as IEnrollmentRepository;

  const contentClient = {
    getContentMetadata: jest.fn(),
    checkVisibilityForUser: visibilityError
      ? mockFn().mockResolvedValue(Result.fail(new ContentClientError('timeout')))
      : mockFn().mockResolvedValue(Result.ok({ isVisible })),
    getAccessTier: tierError
      ? mockFn().mockResolvedValue(Result.fail(new ContentClientError('timeout')))
      : mockFn().mockResolvedValue(Result.ok({ accessTier, maintenanceStatus })),
    getContainerLeafItems: jest.fn(),
    getContainerOwner: ownerLookupError
      ? mockFn().mockResolvedValue(Result.fail(new ContentClientError('timeout')))
      : mockFn().mockResolvedValue(Result.ok({ ownerUserId: OWNER_ID, ownerSchoolId })),
  } as unknown as IContentClient;

  const orgClient = {
    getMemberRole: orgError
      ? mockFn().mockResolvedValue(Result.fail(new OrganizationClientError('timeout')))
      : mockFn().mockResolvedValue(Result.ok(memberRole)),
    getLearnerWorkspace: workspaceLookupError
      ? mockFn().mockResolvedValue(Result.fail(new OrganizationClientError('timeout')))
      : mockFn().mockResolvedValue(
          Result.ok({ schoolId: learnerWorkspaceId, groupId: null, groupName: null }),
        ),
  } as unknown as IOrganizationClient;

  const publisher = {
    publish: mockFn().mockResolvedValue(undefined),
  } as unknown as IEventPublisher;

  const clock: IClock = { now: () => NOW };

  return {
    handler: new EnrollInContainerHandler(repo, contentClient, orgClient, publisher, clock),
    repo,
    publisher,
    contentClient,
    orgClient,
  };
};

describe('EnrollInContainerHandler', () => {
  it('enrolls on PUBLIC_FREE tier', async () => {
    const { handler, repo, publisher } = makeHandler();
    const cmd = new EnrollInContainerCommand(USER_ID, CONTAINER_ID, SCHOOL_ID);

    const result = await handler.execute(cmd);

    expect(result.isOk).toBe(true);
    expect(result.value.userId).toBe(USER_ID);
    expect(result.value.status).toBe('ACTIVE');
    expect(repo.save).toHaveBeenCalledTimes(1);
    expect(publisher.publish).toHaveBeenCalledWith('learning.enrollment.created', expect.any(Object));
  });

  it('fails if already enrolled (ACTIVE)', async () => {
    const existing = Enrollment.create({ userId: USER_ID, containerId: CONTAINER_ID }, NOW);
    const { handler } = makeHandler({ existingEnrollment: existing });
    const cmd = new EnrollInContainerCommand(USER_ID, CONTAINER_ID);

    const result = await handler.execute(cmd);

    expect(result.isFail).toBe(true);
    expect(result.error).toBeInstanceOf(EnrollmentAlreadyExistsError);
  });

  // The row is unique on (userId, containerId), so "enrol again" has to be the same row
  // brought back — saving a second aggregate reached the database as a constraint
  // violation and the learner got a 500 for pressing Enrol.
  it('revives the row a learner left rather than creating a second one', async () => {
    const existing = Enrollment.create({ userId: USER_ID, containerId: CONTAINER_ID }, NOW);
    existing.unenroll();
    const { handler, repo, publisher } = makeHandler({ existingEnrollment: existing });
    const cmd = new EnrollInContainerCommand(USER_ID, CONTAINER_ID);

    const result = await handler.execute(cmd);

    expect(result.isOk).toBe(true);
    expect(result.value.id).toBe(existing.id);
    expect(result.value.status).toBe('ACTIVE');
    expect(repo.save).toHaveBeenCalledTimes(1);
    expect((repo.save as unknown as jest.Mock).mock.calls[0]?.[0]).toBe(existing);
    // Projections downstream flip a learner back to ACTIVE on this event, keyed by the
    // enrollment id they were already told about.
    expect(publisher.publish).toHaveBeenCalledWith(
      'learning.enrollment.created',
      expect.objectContaining({ enrollmentId: existing.id }),
    );
  });

  // Finishing a course is not "no longer enrolled": re-enrolling would have to clear the
  // completion, and the learner keeps their access either way.
  it('refuses to re-enrol a learner who completed the course', async () => {
    const existing = Enrollment.create({ userId: USER_ID, containerId: CONTAINER_ID }, NOW);
    existing.complete(NOW);
    const { handler, repo } = makeHandler({ existingEnrollment: existing });

    const result = await handler.execute(new EnrollInContainerCommand(USER_ID, CONTAINER_ID));

    expect(result.isFail).toBe(true);
    expect(result.error).toBeInstanceOf(EnrollmentAlreadyExistsError);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('fails with ASSIGNED_ONLY tier', async () => {
    const { handler } = makeHandler({ accessTier: 'ASSIGNED_ONLY' });
    const cmd = new EnrollInContainerCommand(USER_ID, CONTAINER_ID);

    const result = await handler.execute(cmd);

    expect(result.isFail).toBe(true);
    expect(result.error).toBeInstanceOf(AccessDeniedForContainerError);
  });

  it('fails with PUBLIC_PAID tier', async () => {
    const { handler } = makeHandler({ accessTier: 'PUBLIC_PAID' });
    const cmd = new EnrollInContainerCommand(USER_ID, CONTAINER_ID);

    const result = await handler.execute(cmd);

    expect(result.isFail).toBe(true);
    expect(result.error).toBeInstanceOf(AccessDeniedForContainerError);
  });

  it('enrolls on FREE_WITHIN_SCHOOL with valid school membership', async () => {
    const { handler } = makeHandler({ accessTier: 'FREE_WITHIN_SCHOOL', memberRole: 'STUDENT' });
    const cmd = new EnrollInContainerCommand(USER_ID, CONTAINER_ID, SCHOOL_ID);

    const result = await handler.execute(cmd);

    expect(result.isOk).toBe(true);
  });

  it('fails on FREE_WITHIN_SCHOOL without schoolId', async () => {
    const { handler } = makeHandler({ accessTier: 'FREE_WITHIN_SCHOOL' });
    const cmd = new EnrollInContainerCommand(USER_ID, CONTAINER_ID);

    const result = await handler.execute(cmd);

    expect(result.isFail).toBe(true);
    expect(result.error).toBeInstanceOf(AccessDeniedForContainerError);
  });

  it('fails on FREE_WITHIN_SCHOOL when not a school member', async () => {
    const { handler } = makeHandler({ accessTier: 'FREE_WITHIN_SCHOOL', memberRole: null });
    const cmd = new EnrollInContainerCommand(USER_ID, CONTAINER_ID, SCHOOL_ID);

    const result = await handler.execute(cmd);

    expect(result.isFail).toBe(true);
    expect(result.error).toBeInstanceOf(AccessDeniedForContainerError);
  });

  it('fails when Content Service is unavailable', async () => {
    const { handler } = makeHandler({ tierError: true });
    const cmd = new EnrollInContainerCommand(USER_ID, CONTAINER_ID);

    const result = await handler.execute(cmd);

    expect(result.isFail).toBe(true);
    expect(result.error).toBeInstanceOf(ContentServiceUnavailableError);
  });

  // A public course is the learner's own: enrolling in it never makes them a school's —
  // the school would pay for their AI and count them as its student (plan 83, step 3).
  describe('workspace attribution', () => {
    it('files a public course under no workspace, asking nobody', async () => {
      const { handler, publisher, orgClient, contentClient } = makeHandler();

      const result = await handler.execute(new EnrollInContainerCommand(USER_ID, CONTAINER_ID));

      expect(result.isOk).toBe(true);
      expect(result.value.schoolId).toBeNull();
      expect(publisher.publish).toHaveBeenCalledWith(
        'learning.enrollment.created',
        expect.objectContaining({ schoolId: null }),
      );
      expect(orgClient.getLearnerWorkspace).not.toHaveBeenCalled();
      expect(contentClient.getContainerOwner).not.toHaveBeenCalled();
    });

    it('ignores a school the caller names for a public course', async () => {
      const { handler } = makeHandler();

      const result = await handler.execute(
        new EnrollInContainerCommand(USER_ID, CONTAINER_ID, SCHOOL_ID),
      );

      expect(result.isOk).toBe(true);
      expect(result.value.schoolId).toBeNull();
    });

    it('files a course of the school\'s own shelf under that school', async () => {
      const { handler } = makeHandler({ accessTier: 'FREE_WITHIN_SCHOOL' });

      const result = await handler.execute(
        new EnrollInContainerCommand(USER_ID, CONTAINER_ID, SCHOOL_ID),
      );

      expect(result.value.schoolId).toBe(SCHOOL_ID);
    });

    it('clears an old attribution from a public-course row the learner comes back to', async () => {
      const existing = Enrollment.create(
        { userId: USER_ID, containerId: CONTAINER_ID, schoolId: SCHOOL_ID },
        NOW,
      );
      existing.unenroll();
      const { handler } = makeHandler({ existingEnrollment: existing });

      const result = await handler.execute(new EnrollInContainerCommand(USER_ID, CONTAINER_ID));

      expect(result.isOk).toBe(true);
      expect(result.value.schoolId).toBeNull();
    });
  });

  // Plan 91, 1.8-227: a tier is not a right to see the course.
  describe('the right to see the course', () => {
    it('refuses a free course the learner may not view, saving nothing', async () => {
      const { handler, repo, publisher, contentClient } = makeHandler({ isVisible: false });

      const result = await handler.execute(new EnrollInContainerCommand(USER_ID, CONTAINER_ID));

      expect(result.error).toBeInstanceOf(AccessDeniedForContainerError);
      expect(contentClient.checkVisibilityForUser).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'CONTAINER', id: CONTAINER_ID }),
        USER_ID,
      );
      expect(repo.save).not.toHaveBeenCalled();
      expect(publisher.publish).not.toHaveBeenCalled();
    });

    it('does not let a learner who left back into a course closed to them since', async () => {
      const existing = Enrollment.create({ userId: USER_ID, containerId: CONTAINER_ID }, NOW);
      existing.unenroll();
      const { handler, repo } = makeHandler({ existingEnrollment: existing, isVisible: false });

      const result = await handler.execute(new EnrollInContainerCommand(USER_ID, CONTAINER_ID));

      expect(result.error).toBeInstanceOf(AccessDeniedForContainerError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('fails closed when the right cannot be read', async () => {
      const { handler, repo } = makeHandler({ visibilityError: true });

      const result = await handler.execute(new EnrollInContainerCommand(USER_ID, CONTAINER_ID));

      expect(result.error).toBeInstanceOf(ContentServiceUnavailableError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it("refuses another school's course named under the caller's own school", async () => {
      const { handler, repo, orgClient } = makeHandler({
        accessTier: 'FREE_WITHIN_SCHOOL',
        ownerSchoolId: 'ffffffff-0000-4000-8000-000000000006',
      });

      const result = await handler.execute(
        new EnrollInContainerCommand(USER_ID, CONTAINER_ID, SCHOOL_ID),
      );

      expect(result.error).toBeInstanceOf(AccessDeniedForContainerError);
      expect(orgClient.getMemberRole).not.toHaveBeenCalled();
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('fails closed when the owning school cannot be read', async () => {
      const { handler } = makeHandler({ accessTier: 'FREE_WITHIN_SCHOOL', ownerLookupError: true });

      const result = await handler.execute(
        new EnrollInContainerCommand(USER_ID, CONTAINER_ID, SCHOOL_ID),
      );

      expect(result.error).toBeInstanceOf(ContentServiceUnavailableError);
    });
  });

  // Plan 90, Q5: an obsolete course takes no new learners; an unmaintained one still does.
  describe('course maintenance status', () => {
    it('refuses an obsolete course with COURSE_OBSOLETE, saving nothing', async () => {
      const { handler, repo, publisher } = makeHandler({ maintenanceStatus: 'obsolete' });

      const result = await handler.execute(new EnrollInContainerCommand(USER_ID, CONTAINER_ID));

      expect(result.isFail).toBe(true);
      expect(result.error).toBeInstanceOf(CourseObsoleteError);
      expect(result.error.message).toBe('COURSE_OBSOLETE');
      expect(repo.save).not.toHaveBeenCalled();
      expect(publisher.publish).not.toHaveBeenCalled();
    });

    it('refuses before asking organization, whatever the tier', async () => {
      const { handler, orgClient } = makeHandler({
        accessTier: 'FREE_WITHIN_SCHOOL',
        maintenanceStatus: 'obsolete',
      });

      const result = await handler.execute(
        new EnrollInContainerCommand(USER_ID, CONTAINER_ID, SCHOOL_ID),
      );

      expect(result.error).toBeInstanceOf(CourseObsoleteError);
      expect(orgClient.getMemberRole).not.toHaveBeenCalled();
    });

    it('does not let a learner who left come back to an obsolete course', async () => {
      const existing = Enrollment.create({ userId: USER_ID, containerId: CONTAINER_ID }, NOW);
      existing.unenroll();
      const { handler, repo } = makeHandler({
        existingEnrollment: existing,
        maintenanceStatus: 'obsolete',
      });

      const result = await handler.execute(new EnrollInContainerCommand(USER_ID, CONTAINER_ID));

      expect(result.error).toBeInstanceOf(CourseObsoleteError);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('still tells an enrolled learner they are enrolled rather than obsolete', async () => {
      const existing = Enrollment.create({ userId: USER_ID, containerId: CONTAINER_ID }, NOW);
      const { handler } = makeHandler({
        existingEnrollment: existing,
        maintenanceStatus: 'obsolete',
      });

      const result = await handler.execute(new EnrollInContainerCommand(USER_ID, CONTAINER_ID));

      expect(result.error).toBeInstanceOf(EnrollmentAlreadyExistsError);
    });

    it('enrols in an unmaintained course', async () => {
      const { handler } = makeHandler({ maintenanceStatus: 'unmaintained' });

      const result = await handler.execute(new EnrollInContainerCommand(USER_ID, CONTAINER_ID));

      expect(result.isOk).toBe(true);
    });
  });

  it('fails when Organization Service is unavailable', async () => {
    const { handler } = makeHandler({ accessTier: 'FREE_WITHIN_SCHOOL', orgError: true });
    const cmd = new EnrollInContainerCommand(USER_ID, CONTAINER_ID, SCHOOL_ID);

    const result = await handler.execute(cmd);

    expect(result.isFail).toBe(true);
    expect(result.error).toBeInstanceOf(OrganizationServiceUnavailableError);
  });
});
