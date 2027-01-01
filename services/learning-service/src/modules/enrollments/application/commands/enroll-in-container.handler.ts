import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { Inject, Logger } from '@nestjs/common';
import { ENROLLMENT_REPOSITORY, type IEnrollmentRepository } from '../../domain/repositories/enrollment.repository.interface.js';
import { CONTENT_CLIENT, type IContentClient } from '../../../../shared/application/ports/content-client.port.js';
import { ORGANIZATION_CLIENT, type IOrganizationClient } from '../../../../shared/application/ports/organization-client.port.js';
import { LEARNING_EVENT_PUBLISHER, type IEventPublisher } from '../../../../shared/application/ports/event-publisher.port.js';
import { CLOCK, type IClock } from '../../../../shared/application/ports/clock.port.js';
import { Enrollment } from '../../domain/entities/enrollment.entity.js';
import { Result } from '../../../../shared/kernel/result.js';
import { ContentRef } from '../../../../shared/domain/value-objects/content-ref.js';
import { toEnrollmentDto, type EnrollmentDto } from '../dto/enrollment.dto.js';
import {
  EnrollmentAlreadyExistsError,
  AccessDeniedForContainerError,
  ContentServiceUnavailableError,
  CourseObsoleteError,
  OrganizationServiceUnavailableError,
  type EnrollmentApplicationError,
} from '../errors/enrollment-application.errors.js';
import { EnrollInContainerCommand } from './enroll-in-container.command.js';

@CommandHandler(EnrollInContainerCommand)
export class EnrollInContainerHandler
  implements ICommandHandler<EnrollInContainerCommand, Result<EnrollmentDto, EnrollmentApplicationError>>
{
  private readonly logger = new Logger(EnrollInContainerHandler.name);

  constructor(
    @Inject(ENROLLMENT_REPOSITORY) private readonly repo: IEnrollmentRepository,
    @Inject(CONTENT_CLIENT) private readonly contentClient: IContentClient,
    @Inject(ORGANIZATION_CLIENT) private readonly orgClient: IOrganizationClient,
    @Inject(LEARNING_EVENT_PUBLISHER) private readonly publisher: IEventPublisher,
    @Inject(CLOCK) private readonly clock: IClock,
  ) {}

  async execute(cmd: EnrollInContainerCommand): Promise<Result<EnrollmentDto, EnrollmentApplicationError>> {
    // A learner who already holds this course is told so; one who left it is let back in
    // on the row they left behind. Building a second aggregate for them used to break the
    // `(userId, containerId)` unique index and surface as a 500 — an ordinary act
    // answered with an incident.
    const existing = await this.repo.findByUserAndContainer(cmd.userId, cmd.containerId);
    if (existing && existing.status !== 'UNENROLLED') {
      return Result.fail(new EnrollmentAlreadyExistsError(cmd.containerId));
    }

    const tierResult = await this.contentClient.getAccessTier(cmd.containerId);
    if (tierResult.isFail) {
      return Result.fail(new ContentServiceUnavailableError(tierResult.error.message));
    }

    const { accessTier: tier, maintenanceStatus } = tierResult.value;

    // An obsolete course takes no new learners, whatever its tier; one who left it does
    // not come back either — the course is on its way out (plan 90, Q5).
    if (maintenanceStatus === 'obsolete') {
      return Result.fail(new CourseObsoleteError());
    }

    if (tier === 'ASSIGNED_ONLY') {
      return Result.fail(new AccessDeniedForContainerError(tier));
    }

    // The tier says on what terms a course is joined, not who may see it: a `shared` or `private`
    // course with a free tier took anyone who knew its id, and the enrolment then opened the
    // contents of its modules (plan 91, 1.8-227). Content answers by the same `view` rule as its
    // own routes; an unreadable answer is no right.
    const ref = ContentRef.create('CONTAINER', cmd.containerId);
    if (ref.isFail) {
      return Result.fail(new AccessDeniedForContainerError('not visible'));
    }
    const visibility = await this.contentClient.checkVisibilityForUser(ref.value, cmd.userId);
    if (visibility.isFail) {
      return Result.fail(new ContentServiceUnavailableError(visibility.error.message));
    }
    if (!visibility.value.isVisible) {
      return Result.fail(new AccessDeniedForContainerError('not visible'));
    }

    if (tier === 'FREE_WITHIN_SCHOOL') {
      if (!cmd.schoolId) {
        return Result.fail(new AccessDeniedForContainerError('FREE_WITHIN_SCHOOL requires school membership'));
      }
      // Free within the school that owns the course — not within any school the caller is in and
      // names, which would then be filed as the payer of this learner's study.
      const owner = await this.contentClient.getContainerOwner(cmd.containerId);
      if (owner.isFail) {
        return Result.fail(new ContentServiceUnavailableError(owner.error.message));
      }
      if (owner.value.ownerSchoolId !== cmd.schoolId) {
        return Result.fail(new AccessDeniedForContainerError('The course belongs to another school'));
      }
      const roleResult = await this.orgClient.getMemberRole(cmd.schoolId, cmd.userId);
      if (roleResult.isFail) {
        return Result.fail(new OrganizationServiceUnavailableError(roleResult.error.message));
      }
      if (!roleResult.value) {
        return Result.fail(new AccessDeniedForContainerError('User is not a member of the school'));
      }
    }

    if (tier === 'PUBLIC_PAID' || tier === 'ENTITLEMENT_REQUIRED') {
      return Result.fail(new AccessDeniedForContainerError(tier));
    }

    // Which workspace this enrolment belongs to. Only a school's own shelf makes the learner
    // the school's — the FREE_WITHIN_SCHOOL tier, with membership checked above. Enrolling in
    // a public course is the learner's own act: it is never filed under a school, neither the
    // one the caller names (unchecked on a public course) nor one guessed from the learner's
    // rosters, or the school would pay for its AI and count the learner on its dashboards
    // (plan 83, step 3). A school's students get a public course as a school's through a
    // group assignment, which states the school itself.
    const schoolId = tier === 'FREE_WITHIN_SCHOOL' ? cmd.schoolId! : null;

    let enrollment: Enrollment;
    if (existing) {
      const revived = existing.reenrol(this.clock.now(), schoolId);
      if (revived.isFail) {
        return Result.fail(new EnrollmentAlreadyExistsError(cmd.containerId));
      }
      enrollment = existing;
    } else {
      enrollment = Enrollment.create(
        { userId: cmd.userId, containerId: cmd.containerId, schoolId },
        this.clock.now(),
      );
    }

    await this.repo.save(enrollment);

    for (const event of enrollment.getDomainEvents()) {
      await this.publisher.publish(
        (event as { eventType: string }).eventType,
        (event as any).payload,
      );
    }
    enrollment.clearDomainEvents();

    this.logger.log(
      `${existing ? 'Re-enrolled' : 'Enrolled'} user ${cmd.userId} in container ${cmd.containerId}`,
    );
    return Result.ok(toEnrollmentDto(enrollment));
  }
}
