import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/configuration.js';
import { CqrsModule } from '@nestjs/cqrs';

import { SCHOOL_REPOSITORY } from './domain/repositories/school.repository.interface.js';
import { SCHOOL_INVITATION_REPOSITORY } from './domain/repositories/school-invitation.repository.interface.js';
import { SCHOOL_GROUP_REPOSITORY } from './domain/repositories/school-group.repository.interface.js';
import { GROUP_TEACHER_REPOSITORY } from './domain/repositories/group-teacher.repository.interface.js';
import { GROUP_MATERIAL_REPOSITORY } from './domain/repositories/group-material.repository.interface.js';
import { SCHOOL_ONBOARDING_SETTINGS_REPOSITORY } from './domain/repositories/school-onboarding-settings.repository.interface.js';
import { SCHOOL_MEMBERSHIP_REPOSITORY } from './domain/repositories/school-membership.repository.interface.js';
import { PROFILE_SERVICE_PORT } from '../../shared/application/ports/profile-service.interface.js';
import { WORKSPACE_ENTITLEMENTS_PORT } from '../../shared/application/ports/workspace-entitlements.interface.js';

import { SchoolPrismaRepository } from './infrastructure/persistence/school.prisma.repository.js';
import { SchoolInvitationPrismaRepository } from './infrastructure/persistence/school-invitation.prisma.repository.js';
import { SchoolGroupPrismaRepository } from './infrastructure/persistence/school-group.prisma.repository.js';
import { GroupTeacherPrismaRepository } from './infrastructure/persistence/group-teacher.prisma.repository.js';
import { GroupMaterialPrismaRepository } from './infrastructure/persistence/group-material.prisma.repository.js';
import { SchoolOnboardingSettingsPrismaRepository } from './infrastructure/persistence/school-onboarding-settings.prisma.repository.js';
import { SchoolMembershipPrismaRepository } from './infrastructure/persistence/school-membership.prisma.repository.js';
import { InvitationTokenService } from './infrastructure/invitation-token.service.js';
import { ProfileServiceHttpClient } from '../../infrastructure/profile/profile-service.http-client.js';
import { SchedulingServiceHttpClient } from '../../infrastructure/scheduling/scheduling-service.http-client.js';
import { SubscriptionServiceHttpClient } from '../../infrastructure/subscription/subscription-service.http-client.js';

import { CreateSchoolHandler } from './application/commands/create-school/create-school.handler.js';
import { UpdateSchoolHandler } from './application/commands/update-school/update-school.handler.js';
import { DeleteSchoolHandler } from './application/commands/delete-school/delete-school.handler.js';
import { AddMemberHandler } from './application/commands/add-member/add-member.handler.js';
import { RemoveMemberHandler } from './application/commands/remove-member/remove-member.handler.js';
import { UpdateStudentHandler } from './application/commands/update-student/update-student.handler.js';
import { TransferStudentHandler } from './application/commands/transfer-student/transfer-student.handler.js';
import { UpdateGroupMemberRoleHandler } from './application/commands/update-group-member-role/update-group-member-role.handler.js';
import { RemoveStudentHandler } from './application/commands/remove-student/remove-student.handler.js';
import { EraseDeletedUserHandler } from './application/commands/erase-deleted-user/erase-deleted-user.handler.js';
import { DELETED_USER_ERASER } from './application/ports/deleted-user-eraser.interface.js';
import { DeletedUserPrismaEraser } from './infrastructure/persistence/deleted-user.prisma.eraser.js';
import { NudgeStudentHandler } from './application/commands/nudge-student/nudge-student.handler.js';
import { RemindReviewerHandler } from './application/commands/remind-reviewer/remind-reviewer.handler.js';
import { SendInvitationHandler } from './application/commands/send-invitation/send-invitation.handler.js';
import { AcceptInvitationHandler } from './application/commands/accept-invitation/accept-invitation.handler.js';
import { ResendSchoolInvitationHandler } from './application/commands/resend-invitation/resend-invitation.handler.js';
import { RevokeSchoolInvitationHandler } from './application/commands/revoke-invitation/revoke-invitation.handler.js';
import { CreateSchoolGroupHandler } from './application/commands/create-school-group/create-school-group.handler.js';
import { UpdateSchoolGroupHandler } from './application/commands/update-school-group/update-school-group.handler.js';
import { DeleteSchoolGroupHandler } from './application/commands/delete-school-group/delete-school-group.handler.js';
import { PublishSchoolGroupHandler } from './application/commands/publish-school-group/publish-school-group.handler.js';
import { ArchiveSchoolGroupHandler } from './application/commands/archive-school-group/archive-school-group.handler.js';
import { AssignGroupTeacherHandler } from './application/commands/assign-group-teacher/assign-group-teacher.handler.js';
import { RemoveGroupTeacherHandler } from './application/commands/remove-group-teacher/remove-group-teacher.handler.js';
import { AddGroupMaterialHandler } from './application/commands/add-group-material/add-group-material.handler.js';
import { RemoveGroupMaterialHandler } from './application/commands/remove-group-material/remove-group-material.handler.js';
import { UpdateTeacherAttrsHandler } from './application/commands/update-teacher-attrs/update-teacher-attrs.handler.js';
import { AddGroupMemberHandler } from './application/commands/add-group-member/add-group-member.handler.js';
import { RemoveGroupMemberHandler } from './application/commands/remove-group-member/remove-group-member.handler.js';
import { UpdateMemberPermissionsHandler } from './application/commands/update-member-permissions/update-member-permissions.handler.js';
import { UpsertOnboardingSettingsHandler } from './application/commands/upsert-onboarding-settings/upsert-onboarding-settings.handler.js';
import { CreateMembershipHandler } from './application/commands/create-membership/create-membership.handler.js';
import { ApproveMembershipHandler } from './application/commands/approve-membership/approve-membership.handler.js';
import { RejectMembershipHandler } from './application/commands/reject-membership/reject-membership.handler.js';
import { SetMembershipAvailabilityHandler } from './application/commands/set-membership-availability/set-membership-availability.handler.js';
import { SetMembershipAgeBandHandler } from './application/commands/set-membership-age-band/set-membership-age-band.handler.js';
import { AssignMembershipGroupHandler } from './application/commands/assign-membership-group/assign-membership-group.handler.js';
import { CompleteMembershipOnboardingHandler } from './application/commands/complete-membership-onboarding/complete-membership-onboarding.handler.js';
import { MarkGroupAssignedSeenHandler } from './application/commands/mark-group-assigned-seen/mark-group-assigned-seen.handler.js';

import { GetSchoolHandler } from './application/queries/get-school/get-school.handler.js';
import { GetWorkspaceHandler } from './application/queries/get-workspace/get-workspace.handler.js';
import { GetSchoolBySlugHandler } from './application/queries/get-school-by-slug/get-school-by-slug.handler.js';
import { ListMySchoolsHandler } from './application/queries/list-my-schools/list-my-schools.handler.js';
import { CheckNameAvailableHandler } from './application/queries/check-name-available/check-name-available.handler.js';
import { CheckSlugAvailableHandler } from './application/queries/check-slug-available/check-slug-available.handler.js';
import { ListSchoolInvitationsHandler } from './application/queries/list-school-invitations/list-school-invitations.handler.js';
import { GetSchoolGroupHandler } from './application/queries/get-school-group/get-school-group.handler.js';
import { ListSchoolGroupsHandler } from './application/queries/list-school-groups/list-school-groups.handler.js';
import { ListSchoolTeachersHandler } from './application/queries/list-school-teachers/list-school-teachers.handler.js';
import { ListSchoolMembersHandler } from './application/queries/list-school-members/list-school-members.handler.js';
import { GetStudentDetailHandler } from './application/queries/get-student-detail/get-student-detail.handler.js';
import { GetStudentMembershipsHandler } from './application/queries/get-student-memberships/get-student-memberships.handler.js';
import { GetStudentHistoryHandler } from './application/queries/get-student-history/get-student-history.handler.js';
import { CountSchoolInvitationsHandler } from './application/queries/count-school-invitations/count-school-invitations.handler.js';
import { GetSchoolInvitationPreviewHandler } from './application/queries/get-invitation-preview/get-invitation-preview.handler.js';
import { GetMyPermissionsHandler } from './application/queries/get-my-permissions/get-my-permissions.handler.js';
import { GetReviewSettingsHandler } from './application/queries/get-review-settings/get-review-settings.handler.js';
import { UpdateReviewSettingsHandler } from './application/commands/update-review-settings/update-review-settings.handler.js';
import { GetReviewAiPolicyHandler } from './application/queries/get-review-ai-policy/get-review-ai-policy.handler.js';
import { UpdateReviewAiPolicyHandler } from './application/commands/update-review-ai-policy/update-review-ai-policy.handler.js';
import { GetReviewEffortMinutesHandler } from './application/queries/get-review-effort-minutes/get-review-effort-minutes.handler.js';
import { UpdateReviewEffortMinutesHandler } from './application/commands/update-review-effort-minutes/update-review-effort-minutes.handler.js';
import { GetSchoolSeatsHandler } from './application/queries/get-school-seats/get-school-seats.handler.js';
import { GetSchoolLifecycleHandler } from './application/queries/get-school-lifecycle/get-school-lifecycle.handler.js';
import { LookupSchoolUserHandler } from './application/queries/lookup-school-user/lookup-school-user.handler.js';
import { USER_EMAIL_LOOKUP } from './application/ports/user-email-lookup.port.js';
import { LOOKUP_RATE_LIMITER } from './application/ports/lookup-rate-limiter.port.js';
import { ProfileUserLookupHttpClient } from '../../infrastructure/profile/profile-user-lookup.http-client.js';
import { RedisLookupRateLimiter } from '../../infrastructure/cache/redis-lookup-rate-limiter.js';
import { GetAssistantAccessHandler } from './application/queries/get-assistant-access/get-assistant-access.handler.js';
import { UpdateAssistantAccessHandler } from './application/commands/update-assistant-access/update-assistant-access.handler.js';
import { GetAiPrecheckSettingsHandler } from './application/queries/get-ai-precheck-settings/get-ai-precheck-settings.handler.js';
import { UpdateAiPrecheckSettingsHandler } from './application/commands/update-ai-precheck-settings/update-ai-precheck-settings.handler.js';
import { GetOnboardingSettingsHandler } from './application/queries/get-onboarding-settings/get-onboarding-settings.handler.js';
import { ListMembershipsHandler } from './application/queries/list-memberships/list-memberships.handler.js';
import { GetMyMembershipHandler } from './application/queries/get-my-membership/get-my-membership.handler.js';
import { GetPublicSchoolHandler } from './application/queries/get-public-school/get-public-school.handler.js';
import { ListPublicSchoolsHandler } from './application/queries/list-public-schools/list-public-schools.handler.js';
import { GetLearnerReviewContextHandler } from './application/queries/get-learner-review-context/get-learner-review-context.handler.js';
import { GetLearnerPositionContextHandler } from './application/queries/get-learner-position-context/get-learner-position-context.handler.js';
import { GetStudentStandingHandler } from './application/queries/get-student-standing/get-student-standing.handler.js';
import { GetReviewReviewersHandler } from './application/queries/get-review-reviewers/get-review-reviewers.handler.js';
import { GetReviewEscalationRecipientsHandler } from './application/queries/get-review-escalation-recipients/get-review-escalation-recipients.handler.js';
import { GetReviewScopeHandler } from './application/queries/get-review-scope/get-review-scope.handler.js';

import { SchoolsController } from './presentation/controllers/schools.controller.js';
import { WorkspacesController } from './presentation/controllers/workspaces.controller.js';
import { InvitationsController } from './presentation/controllers/invitations.controller.js';
import { InternalController } from './presentation/controllers/internal.controller.js';
import { InternalReviewController } from './presentation/controllers/internal-review.controller.js';
import { InternalLearnerController } from './presentation/controllers/internal-learner.controller.js';
import { SchoolGroupsController } from './presentation/controllers/school-groups.controller.js';
import { SchoolTeachersController } from './presentation/controllers/school-teachers.controller.js';
import { SchoolMembersController } from './presentation/controllers/school-members.controller.js';
import { EnrollmentController } from './presentation/controllers/enrollment.controller.js';
import { CapabilityResolverService } from './application/services/capability-resolver.service.js';
import { ProfileUpdatedConsumer } from './infrastructure/events/profile-updated.consumer.js';
import { UserRegisteredConsumer } from './infrastructure/events/user-registered.consumer.js';
import { UserDeletedConsumer } from './infrastructure/events/user-deleted.consumer.js';
import { EntitlementsChangedConsumer } from './infrastructure/events/entitlements-changed.consumer.js';
import { ProjectedSeatLimitReader } from './application/services/projected-seat-limit.reader.js';
import { StudentSeatGate } from './application/services/student-seat-gate.service.js';
import { StudentSeatPrismaRepository } from './infrastructure/persistence/student-seat.prisma.repository.js';
import { STUDENT_SEAT_REPOSITORY } from './domain/repositories/student-seat.repository.interface.js';
import { SeatLimitPrismaProjection } from '../../infrastructure/persistence/seat-limit.prisma.projection.js';
import {
  SEAT_LIMIT_PROJECTION,
  SEAT_LIMIT_READER,
  SEAT_LIMIT_SOURCE,
  type ISeatLimitProjection,
  type ISeatLimitSource,
} from '../../shared/application/ports/seat-limit.interface.js';
import { ProvisionSoloWorkspaceHandler } from './application/commands/provision-solo-workspace/provision-solo-workspace.handler.js';
import { GetSoloWorkspaceHandler } from './application/queries/get-solo-workspace/get-solo-workspace.handler.js';

const CommandHandlers = [
  UpdateReviewSettingsHandler,
  UpdateReviewAiPolicyHandler,
  UpdateReviewEffortMinutesHandler,
  UpdateAssistantAccessHandler,
  UpdateAiPrecheckSettingsHandler,
  CreateSchoolHandler,
  ProvisionSoloWorkspaceHandler,
  UpdateSchoolHandler,
  DeleteSchoolHandler,
  AddMemberHandler,
  RemoveMemberHandler,
  UpdateStudentHandler,
  TransferStudentHandler,
  UpdateGroupMemberRoleHandler,
  RemoveStudentHandler,
  EraseDeletedUserHandler,
  NudgeStudentHandler,
  RemindReviewerHandler,
  SendInvitationHandler,
  AcceptInvitationHandler,
  ResendSchoolInvitationHandler,
  RevokeSchoolInvitationHandler,
  CreateSchoolGroupHandler,
  UpdateSchoolGroupHandler,
  DeleteSchoolGroupHandler,
  PublishSchoolGroupHandler,
  ArchiveSchoolGroupHandler,
  AssignGroupTeacherHandler,
  RemoveGroupTeacherHandler,
  AddGroupMaterialHandler,
  RemoveGroupMaterialHandler,
  UpdateTeacherAttrsHandler,
  AddGroupMemberHandler,
  RemoveGroupMemberHandler,
  UpdateMemberPermissionsHandler,
  UpsertOnboardingSettingsHandler,
  CreateMembershipHandler,
  ApproveMembershipHandler,
  RejectMembershipHandler,
  SetMembershipAvailabilityHandler,
  SetMembershipAgeBandHandler,
  AssignMembershipGroupHandler,
  CompleteMembershipOnboardingHandler,
  MarkGroupAssignedSeenHandler,
];

const QueryHandlers = [
  GetSchoolHandler,
  GetWorkspaceHandler,
  GetSchoolBySlugHandler,
  ListMySchoolsHandler,
  GetSoloWorkspaceHandler,
  CheckNameAvailableHandler,
  CheckSlugAvailableHandler,
  ListSchoolInvitationsHandler,
  GetSchoolGroupHandler,
  ListSchoolGroupsHandler,
  ListSchoolTeachersHandler,
  ListSchoolMembersHandler,
  GetStudentDetailHandler,
  GetStudentMembershipsHandler,
  GetStudentHistoryHandler,
  CountSchoolInvitationsHandler,
  GetSchoolInvitationPreviewHandler,
  GetMyPermissionsHandler,
  GetOnboardingSettingsHandler,
  GetReviewSettingsHandler,
  GetReviewAiPolicyHandler,
  GetReviewEffortMinutesHandler,
  GetAssistantAccessHandler,
  GetSchoolSeatsHandler,
  GetSchoolLifecycleHandler,
  LookupSchoolUserHandler,
  GetAiPrecheckSettingsHandler,
  ListMembershipsHandler,
  GetMyMembershipHandler,
  GetPublicSchoolHandler,
  ListPublicSchoolsHandler,
  GetLearnerReviewContextHandler,
  GetLearnerPositionContextHandler,
  GetStudentStandingHandler,
  GetReviewReviewersHandler,
  GetReviewEscalationRecipientsHandler,
  GetReviewScopeHandler,
];

@Module({
  imports: [CqrsModule],
  controllers: [
    SchoolsController,
    WorkspacesController,
    InvitationsController,
    InternalController,
    InternalReviewController,
    InternalLearnerController,
    SchoolGroupsController,
    SchoolTeachersController,
    SchoolMembersController,
    EnrollmentController,
  ],
  providers: [
    ...CommandHandlers,
    ...QueryHandlers,
    InvitationTokenService,
    CapabilityResolverService,
    ProfileUpdatedConsumer,
    UserRegisteredConsumer,
    UserDeletedConsumer,
    EntitlementsChangedConsumer,
    ProfileServiceHttpClient,
    {
      provide: DELETED_USER_ERASER,
      useClass: DeletedUserPrismaEraser,
    },
    SchedulingServiceHttpClient,
    {
      provide: SCHOOL_REPOSITORY,
      useClass: SchoolPrismaRepository,
    },
    {
      provide: SCHOOL_INVITATION_REPOSITORY,
      useClass: SchoolInvitationPrismaRepository,
    },
    {
      provide: SCHOOL_GROUP_REPOSITORY,
      useClass: SchoolGroupPrismaRepository,
    },
    {
      provide: GROUP_TEACHER_REPOSITORY,
      useClass: GroupTeacherPrismaRepository,
    },
    {
      provide: GROUP_MATERIAL_REPOSITORY,
      useClass: GroupMaterialPrismaRepository,
    },
    {
      provide: SCHOOL_ONBOARDING_SETTINGS_REPOSITORY,
      useClass: SchoolOnboardingSettingsPrismaRepository,
    },
    {
      provide: SCHOOL_MEMBERSHIP_REPOSITORY,
      useClass: SchoolMembershipPrismaRepository,
    },
    {
      provide: PROFILE_SERVICE_PORT,
      useClass: ProfileServiceHttpClient,
    },
    { provide: USER_EMAIL_LOOKUP, useClass: ProfileUserLookupHttpClient },
    {
      provide: LOOKUP_RATE_LIMITER,
      useFactory: (config: ConfigService<Env>) => new RedisLookupRateLimiter(config),
      inject: [ConfigService],
    },
    SubscriptionServiceHttpClient,
    {
      provide: WORKSPACE_ENTITLEMENTS_PORT,
      useExisting: SubscriptionServiceHttpClient,
    },
    // Plan 90, phase 4: the student seat limit — projection first, subscription-service on a miss.
    { provide: SEAT_LIMIT_SOURCE, useExisting: SubscriptionServiceHttpClient },
    { provide: SEAT_LIMIT_PROJECTION, useClass: SeatLimitPrismaProjection },
    {
      provide: SEAT_LIMIT_READER,
      useFactory: (projection: ISeatLimitProjection, source: ISeatLimitSource) =>
        new ProjectedSeatLimitReader(projection, source),
      inject: [SEAT_LIMIT_PROJECTION, SEAT_LIMIT_SOURCE],
    },
    // Step 3: the roster's seat check, counted and written under one lock per school.
    { provide: STUDENT_SEAT_REPOSITORY, useClass: StudentSeatPrismaRepository },
    StudentSeatGate,
  ],
})
export class SchoolsModule {}
