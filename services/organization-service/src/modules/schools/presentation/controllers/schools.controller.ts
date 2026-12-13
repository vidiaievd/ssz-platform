import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ActiveSchoolGuard, AllowInactiveSchool } from '../guards/active-school.guard.js';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Public } from '../../../../common/decorators/public.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import type { JwtPayload } from '../../../../infrastructure/auth/jwt-verifier.service.js';
import { GetPublicSchoolQuery } from '../../application/queries/get-public-school/get-public-school.query.js';
import { ListPublicSchoolsQuery, type PublicSchoolsSortOrder } from '../../application/queries/list-public-schools/list-public-schools.query.js';
import { CheckNameAvailableQuery } from '../../application/queries/check-name-available/check-name-available.query.js';
import { CheckSlugAvailableQuery } from '../../application/queries/check-slug-available/check-slug-available.query.js';
import { GetSchoolBySlugQuery } from '../../application/queries/get-school-by-slug/get-school-by-slug.query.js';
import { CreateSchoolCommand } from '../../application/commands/create-school/create-school.command.js';
import { UpdateSchoolCommand } from '../../application/commands/update-school/update-school.command.js';
import { DeleteSchoolCommand } from '../../application/commands/delete-school/delete-school.command.js';
import { AddMemberCommand } from '../../application/commands/add-member/add-member.command.js';
import { RemoveMemberCommand } from '../../application/commands/remove-member/remove-member.command.js';
import { GetSchoolQuery } from '../../application/queries/get-school/get-school.query.js';
import { ListMySchoolsQuery } from '../../application/queries/list-my-schools/list-my-schools.query.js';
import { ListSchoolMembersQuery } from '../../application/queries/list-school-members/list-school-members.query.js';
import { GetStudentDetailQuery } from '../../application/queries/get-student-detail/get-student-detail.query.js';
import { GetStudentMembershipsQuery } from '../../application/queries/get-student-memberships/get-student-memberships.query.js';
import { GetStudentHistoryQuery } from '../../application/queries/get-student-history/get-student-history.query.js';
import { UpdateStudentCommand } from '../../application/commands/update-student/update-student.command.js';
import { TransferStudentCommand } from '../../application/commands/transfer-student/transfer-student.command.js';
import { RemoveStudentCommand } from '../../application/commands/remove-student/remove-student.command.js';
import { NudgeStudentCommand } from '../../application/commands/nudge-student/nudge-student.command.js';
import { RemindReviewerCommand } from '../../application/commands/remind-reviewer/remind-reviewer.command.js';
import { CreateSchoolRequestDto } from '../dto/create-school.request.dto.js';
import { UpdateSchoolRequestDto } from '../dto/update-school.request.dto.js';
import { AddMemberRequestDto } from '../dto/add-member.request.dto.js';
import {
  MemberRosterItemResponseDto,
  PublicSchoolResponseDto,
  PublicSchoolsPageResponseDto,
  SchoolResponseDto,
  SchoolSummaryResponseDto,
  SlugAvailabilityResponseDto,
} from '../dto/school.response.dto.js';
import { StudentDetailResponseDto } from '../dto/student-detail.response.dto.js';
import { StudentMembershipResponseDto } from '../dto/student-membership.response.dto.js';
import { StudentLevelHistoryEntryResponseDto } from '../dto/student-level-history.response.dto.js';
import { NudgeStudentResponseDto } from '../dto/nudge-student.response.dto.js';
import {
  RemindReviewerRequestDto,
  RemindReviewerResponseDto,
} from '../dto/remind-reviewer.dto.js';
import { UpdateStudentRequestDto } from '../dto/update-student.request.dto.js';
import { TransferStudentRequestDto } from '../dto/transfer-student.request.dto.js';
import { MemberRole } from '../../domain/value-objects/member-role.vo.js';
import { GetReviewSettingsQuery } from '../../application/queries/get-review-settings/get-review-settings.query.js';
import { UpdateReviewSettingsCommand } from '../../application/commands/update-review-settings/update-review-settings.command.js';
import {
  ReviewAiPolicyResponseDto,
  ReviewSettingsResponseDto,
  UpdateReviewAiPolicyRequestDto,
  UpdateReviewSettingsRequestDto,
  ReviewEffortMinutesResponseDto,
  UpdateReviewEffortMinutesRequestDto,
} from '../dto/review-settings.dto.js';
import { GetReviewEffortMinutesQuery } from '../../application/queries/get-review-effort-minutes/get-review-effort-minutes.query.js';
import { UpdateReviewEffortMinutesCommand } from '../../application/commands/update-review-effort-minutes/update-review-effort-minutes.command.js';
import { GetAssistantAccessQuery } from '../../application/queries/get-assistant-access/get-assistant-access.query.js';
import { UpdateAssistantAccessCommand } from '../../application/commands/update-assistant-access/update-assistant-access.command.js';
import {
  AssistantAccessResponseDto,
  UpdateAssistantAccessRequestDto,
} from '../dto/assistant-access.dto.js';
import { GetAiPrecheckSettingsQuery } from '../../application/queries/get-ai-precheck-settings/get-ai-precheck-settings.query.js';
import { UpdateAiPrecheckSettingsCommand } from '../../application/commands/update-ai-precheck-settings/update-ai-precheck-settings.command.js';
import {
  AiPrecheckSettingsResponseDto,
  UpdateAiPrecheckSettingsRequestDto,
} from '../dto/ai-precheck-settings.dto.js';
import { GetReviewAiPolicyQuery } from '../../application/queries/get-review-ai-policy/get-review-ai-policy.query.js';
import { UpdateReviewAiPolicyCommand } from '../../application/commands/update-review-ai-policy/update-review-ai-policy.command.js';
import { GetSchoolLifecycleQuery } from '../../application/queries/get-school-lifecycle/get-school-lifecycle.query.js';
import { SchoolLifecycleResponseDto } from '../dto/school-lifecycle-fields.dto.js';
import { GetSchoolSeatsQuery } from '../../application/queries/get-school-seats/get-school-seats.query.js';
import { LookupSchoolUserQuery } from '../../application/queries/lookup-school-user/lookup-school-user.query.js';
import { SchoolUserLookupRequestDto, SchoolUserLookupResponseDto } from '../dto/school-user-lookup.dto.js';
import { SeatUsageResponseDto, SeatsExhaustedErrorDto, SeatsResultResponseDto } from '../dto/seats.response.dto.js';

@ApiTags('Schools')
@ApiBearerAuth('JWT')
// Writes refused while the school is not active (plan 90, phase 5, step 3).
@UseGuards(ActiveSchoolGuard)
@Controller('schools')
export class SchoolsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post()
  @Roles('school_admin')
  @ApiOperation({ summary: 'Create a new school' })
  @ApiResponse({ status: 201, type: SchoolResponseDto })
  @ApiResponse({ status: 403, description: 'Requires school_admin platform role' })
  @ApiResponse({ status: 409, description: 'Name or slug already taken' })
  async createSchool(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateSchoolRequestDto,
  ): Promise<SchoolResponseDto> {
    return this.commandBus.execute(
      new CreateSchoolCommand(
        user.sub,
        dto.name,
        dto.slug,
        dto.description,
        dto.avatarUrl,
        dto.website,
        dto.contactEmail,
        dto.city,
        dto.type,
      ),
    );
  }

  @Get()
  @ApiOperation({ summary: 'List all schools I own or belong to' })
  @ApiResponse({ status: 200, type: [SchoolSummaryResponseDto] })
  async listMySchools(
    @CurrentUser() user: JwtPayload,
  ): Promise<SchoolSummaryResponseDto[]> {
    return this.queryBus.execute(new ListMySchoolsQuery(user.sub));
  }

  @Get('name-available')
  @ApiOperation({ summary: 'Check whether a school name is available' })
  @ApiResponse({ status: 200, schema: { example: { available: true } } })
  async checkNameAvailable(
    @Query('name') name: string,
  ): Promise<{ available: boolean }> {
    return this.queryBus.execute(new CheckNameAvailableQuery(name));
  }

  @Get('slug-available')
  @ApiOperation({ summary: 'Check whether a school slug is available' })
  @ApiResponse({ status: 200, type: SlugAvailabilityResponseDto })
  async checkSlugAvailable(
    @Query('slug') slug: string,
  ): Promise<SlugAvailabilityResponseDto> {
    return this.queryBus.execute(new CheckSlugAvailableQuery(slug));
  }

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'List active schools with optional filtering and cursor pagination (no auth required)' })
  @ApiResponse({ status: 200, type: PublicSchoolsPageResponseDto })
  async listPublicSchools(
    @Query('q') q?: string,
    @Query('type') type?: 'ONLINE' | 'HYBRID',
    @Query('sort') sort?: PublicSchoolsSortOrder,
    @Query('cursor') cursor?: string,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ): Promise<PublicSchoolsPageResponseDto> {
    return this.queryBus.execute(
      new ListPublicSchoolsQuery(q, type, sort, cursor, limit ?? 20),
    );
  }

  @Public()
  @Get('public/:slug')
  @ApiOperation({ summary: 'Get public school page (no auth required)' })
  @ApiResponse({ status: 200, type: PublicSchoolResponseDto })
  @ApiResponse({ status: 404, description: 'School not found or inactive' })
  async getPublicSchool(
    @Param('slug') slug: string,
  ): Promise<PublicSchoolResponseDto> {
    return this.queryBus.execute(new GetPublicSchoolQuery(slug));
  }

  @Get('by-slug/:slug')
  @ApiOperation({ summary: 'Get school by URL slug (members only)' })
  @ApiResponse({ status: 200, type: SchoolResponseDto })
  @ApiResponse({ status: 403, description: 'Not a member' })
  @ApiResponse({ status: 404, description: 'School not found' })
  async getSchoolBySlug(
    @CurrentUser() user: JwtPayload,
    @Param('slug') slug: string,
  ): Promise<SchoolResponseDto> {
    return this.queryBus.execute(new GetSchoolBySlugQuery(slug, user.sub));
  }

  /**
   * Where a school stands — status and its two dates, nothing else — for anyone signed in
   * (plan 91, OQ-139). A learner without a school studies a publisher's course and is not on its
   * roster, so `GET schools/:schoolId` answers them 403; the course home reads this instead to say
   * the school is suspended or closing before the engine refuses a start.
   */
  @Get(':schoolId/status')
  @ApiOperation({ summary: 'Lifecycle status of a school (any signed-in user)' })
  @ApiResponse({ status: 200, type: SchoolLifecycleResponseDto })
  @ApiResponse({ status: 404, description: 'School not found' })
  async getSchoolStatus(
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
  ): Promise<SchoolLifecycleResponseDto> {
    return this.queryBus.execute(new GetSchoolLifecycleQuery(schoolId));
  }

  @Get(':schoolId')
  @ApiOperation({ summary: 'Get school details (members only)' })
  @ApiResponse({ status: 200, type: SchoolResponseDto })
  @ApiResponse({ status: 403, description: 'Not a member' })
  @ApiResponse({ status: 404, description: 'School not found' })
  async getSchool(
    @CurrentUser() user: JwtPayload,
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
  ): Promise<SchoolResponseDto> {
    return this.queryBus.execute(new GetSchoolQuery(schoolId, user.sub));
  }

  @Patch(':schoolId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Update school details and policies (owner/admin)' })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'School not found' })
  @ApiResponse({ status: 409, description: 'Slug already taken' })
  async updateSchool(
    @CurrentUser() user: JwtPayload,
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Body() dto: UpdateSchoolRequestDto,
  ): Promise<void> {
    await this.commandBus.execute(
      new UpdateSchoolCommand(
        user.sub,
        schoolId,
        dto.name,
        dto.slug,
        dto.description,
        dto.avatarUrl,
        dto.website,
        dto.contactEmail,
        dto.city,
        dto.type,
        dto.requireTutorReviewForSelfPaced,
        dto.defaultExplanationLanguage,
        dto.showGroupPositionToStudents,
      ),
    );
  }

  @Delete(':schoolId')
  // The owner may archive a suspended school too; the lifecycle table decides.
  @AllowInactiveSchool()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a school (owner only): it is archived',
    description:
      'The school becomes `closed` and is purged after the archive term (6 months); until then only a platform ' +
      'admin can bring it back.',
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'School not found' })
  @ApiResponse({
    status: 409,
    description:
      '`SCHOOL_TRANSITION_NOT_ALLOWED` — already closed; `SOLO_WORKSPACE_NOT_DELETABLE` — a tutor\'s own workspace',
  })
  async deleteSchool(
    @CurrentUser() user: JwtPayload,
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
  ): Promise<void> {
    await this.commandBus.execute(new DeleteSchoolCommand(user.sub, schoolId));
  }

  @Post(':schoolId/members')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Add a member directly (owner/admin only)' })
  @ApiResponse({ status: 200, type: SeatsResultResponseDto, description: 'Seats after a learner joined (null for staff)' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'School not found' })
  @ApiResponse({ status: 409, description: 'MEMBER_ALREADY_EXISTS, or SEATS_EXHAUSTED (body as SeatsExhaustedErrorDto)' })
  async addMember(
    @CurrentUser() user: JwtPayload,
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Body() dto: AddMemberRequestDto,
  ): Promise<SeatsResultResponseDto> {
    const { seats } = await this.commandBus.execute(
      new AddMemberCommand(user.sub, schoolId, dto.userId, dto.role),
    );
    return { seats };
  }

  @Delete(':schoolId/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a member from the school (or leave)' })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'School not found' })
  async removeMember(
    @CurrentUser() user: JwtPayload,
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<void> {
    await this.commandBus.execute(
      new RemoveMemberCommand(user.sub, schoolId, userId),
    );
  }

  @Get(':schoolId/students')
  @ApiOperation({
    summary: 'List students enrolled in the school (OWNER/ADMIN)',
    description: 'Returns all school members with STUDENT role, enriched with profile data.',
  })
  @ApiResponse({ status: 200, type: [MemberRosterItemResponseDto] })
  @ApiResponse({ status: 403, description: 'Not a member of this school' })
  @ApiResponse({ status: 404, description: 'School not found' })
  async listStudents(
    @CurrentUser() user: JwtPayload,
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
  ): Promise<MemberRosterItemResponseDto[]> {
    return this.queryBus.execute(
      new ListSchoolMembersQuery(user.sub, schoolId, MemberRole.STUDENT),
    );
  }

  @Get(':schoolId/students/:userId')
  @ApiOperation({
    summary: 'Get a single student’s detail (OWNER/ADMIN/SCHEDULER/own teacher/self)',
    description:
      'OWNER/ADMIN/SCHEDULER see everything; TEACHER sees only their own students; the student can see their own record.',
  })
  @ApiResponse({ status: 200, type: StudentDetailResponseDto })
  @ApiResponse({ status: 403, description: 'Not authorized to view this student' })
  @ApiResponse({ status: 404, description: 'School not found or userId is not a student of this school' })
  async getStudent(
    @CurrentUser() user: JwtPayload,
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<StudentDetailResponseDto> {
    return this.queryBus.execute(
      new GetStudentDetailQuery(user.sub, schoolId, userId),
    );
  }

  @Get(':schoolId/students/:userId/memberships')
  @ApiOperation({
    summary: 'Get a student’s group membership history (active + past)',
    description:
      'OWNER/ADMIN/SCHEDULER see everything; TEACHER sees only groups they teach; the student can see their own.',
  })
  @ApiResponse({ status: 200, type: [StudentMembershipResponseDto] })
  @ApiResponse({ status: 403, description: 'Not authorized to view this student' })
  @ApiResponse({ status: 404, description: 'School not found or userId is not a student of this school' })
  async getStudentMemberships(
    @CurrentUser() user: JwtPayload,
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<StudentMembershipResponseDto[]> {
    return this.queryBus.execute(
      new GetStudentMembershipsQuery(user.sub, schoolId, userId),
    );
  }

  @Get(':schoolId/students/:userId/history')
  @ApiOperation({
    summary: "Get a student's CEFR level progression history",
    description:
      'OWNER/ADMIN/SCHEDULER see everything; TEACHER sees only their own students; the student can see their own.',
  })
  @ApiResponse({ status: 200, type: [StudentLevelHistoryEntryResponseDto] })
  @ApiResponse({ status: 403, description: 'Not authorized to view this student' })
  @ApiResponse({ status: 404, description: 'School not found or userId is not a student of this school' })
  async getStudentHistory(
    @CurrentUser() user: JwtPayload,
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<StudentLevelHistoryEntryResponseDto[]> {
    return this.queryBus.execute(
      new GetStudentHistoryQuery(user.sub, schoolId, userId),
    );
  }

  @Patch(':schoolId/students/:userId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Archive/reactivate a student and/or change their CEFR level',
    description:
      'OWNER/ADMIN can change status and/or level. TEACHER can only change level, only for their own students.',
  })
  @ApiResponse({ status: 200, type: SeatsResultResponseDto, description: 'seats is set when the student came back from the archive' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'School not found or userId is not a student of this school' })
  @ApiResponse({ status: 409, type: SeatsExhaustedErrorDto, description: 'SEATS_EXHAUSTED — no seat to bring the student back' })
  async updateStudent(
    @CurrentUser() user: JwtPayload,
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateStudentRequestDto,
  ): Promise<SeatsResultResponseDto> {
    const { seats } = await this.commandBus.execute(
      new UpdateStudentCommand(user.sub, schoolId, userId, dto.status, dto.level),
    );
    return { seats };
  }

  @Post(':schoolId/students/:userId/transfer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Atomically transfer a student between two groups (owner/admin/teacher)' })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'School or target group not found' })
  @ApiResponse({ status: 409, description: 'clash | capacity — pass ?override=true to force' })
  @ApiResponse({ status: 422, description: 'target-archived | already-member | source-not-found' })
  async transferStudent(
    @CurrentUser() user: JwtPayload,
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: TransferStudentRequestDto,
    @Query('override') override?: string,
  ): Promise<void> {
    await this.commandBus.execute(
      new TransferStudentCommand(
        user.sub,
        schoolId,
        userId,
        dto.fromGroupId,
        dto.toGroupId,
        dto.role ?? 'student',
        override === 'true',
      ),
    );
  }

  @Delete(':schoolId/students/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove a student from the school (owner/admin)',
    description:
      'Deactivates the student (status=archived) and exits all their active groups, preserving membership/level history. Does not erase the student record.',
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'School not found or userId is not a student of this school' })
  async removeStudent(
    @CurrentUser() user: JwtPayload,
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<void> {
    await this.commandBus.execute(new RemoveStudentCommand(user.sub, schoolId, userId));
  }

  @Post(':schoolId/students/:userId/nudge')
  @ApiOperation({ summary: 'Send an individual study-reminder nudge to a student (owner/admin/teacher)' })
  @ApiResponse({ status: 200, type: NudgeStudentResponseDto })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'School not found or userId is not a student of this school' })
  @ApiResponse({ status: 429, description: 'Rate-limited — at most one nudge per student per 24h' })
  async nudgeStudent(
    @CurrentUser() user: JwtPayload,
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<NudgeStudentResponseDto> {
    return this.commandBus.execute(new NudgeStudentCommand(user.sub, schoolId, userId));
  }
  /**
   * Ask a colleague to look at what is waiting on them — one message with a number in it.
   *
   * Not a notification: this records that the reminder was asked for, refuses a second one
   * inside a day, and announces it. What the reviewer actually receives is the
   * notification service's business (plan 47).
   */
  @Post(':schoolId/review-reminders')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remind a reviewer of the work waiting on them (owner/admin/manager)' })
  @ApiResponse({ status: 200, type: RemindReviewerResponseDto })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'School not found, or that person is not a member' })
  @ApiResponse({ status: 429, description: 'Rate-limited — at most one reminder per reviewer per 24h' })
  async remindReviewer(
    @CurrentUser() user: JwtPayload,
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Body() dto: RemindReviewerRequestDto,
  ): Promise<RemindReviewerResponseDto> {
    return this.commandBus.execute(
      new RemindReviewerCommand(user.sub, schoolId, dto.teacherId, dto.pending),
    );
  }

  @Get(':id/review-settings')
  @ApiOperation({ summary: 'How long this school promises a learner will wait for a verdict' })
  @ApiResponse({ status: 200, type: ReviewSettingsResponseDto })
  @ApiResponse({ status: 404, description: 'School not found' })
  async getReviewSettings(
    @Param('id', ParseUUIDPipe) schoolId: string,
  ): Promise<ReviewSettingsResponseDto> {
    return this.queryBus.execute(new GetReviewSettingsQuery(schoolId));
  }

  /**
   * Set whole, never patched: the escalation cannot be checked against a promise the
   * request did not send, so both durations travel together (see the command).
   */
  @Put(':id/review-settings')
  @ApiOperation({ summary: 'Set the response time this school promises' })
  @ApiResponse({ status: 200, type: ReviewSettingsResponseDto })
  @ApiResponse({ status: 403, description: 'Only owner or admin' })
  @ApiResponse({ status: 422, description: 'Escalation earlier than the promise itself' })
  async updateReviewSettings(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) schoolId: string,
    @Body() dto: UpdateReviewSettingsRequestDto,
  ): Promise<ReviewSettingsResponseDto> {
    return this.commandBus.execute(
      new UpdateReviewSettingsCommand(
        schoolId,
        user.sub,
        dto.respondWithinHours,
        dto.escalateAfterHours,
        dto.escalateTo,
      ),
    );
  }

  @Get(':id/review-policy')
  @ApiOperation({ summary: 'Who answers this school’s work first — the teacher, or a model (plan 80)' })
  @ApiResponse({ status: 200, type: ReviewAiPolicyResponseDto })
  @ApiResponse({ status: 404, description: 'School not found' })
  async getReviewAiPolicy(
    @Param('id', ParseUUIDPipe) schoolId: string,
  ): Promise<ReviewAiPolicyResponseDto> {
    return this.queryBus.execute(new GetReviewAiPolicyQuery(schoolId));
  }

  @Put(':id/review-policy')
  @ApiOperation({ summary: 'Set who answers this school’s work first (owner/admin)' })
  @ApiResponse({ status: 200, type: ReviewAiPolicyResponseDto })
  @ApiResponse({ status: 403, description: 'Only owner or admin; FEATURE_NOT_ENTITLED — the plan has no school.review_ai_policy' })
  @ApiResponse({ status: 422, description: 'Auto-accept earlier than the escalation in a mode with a model' })
  @ApiResponse({ status: 503, description: 'subscription-service could not confirm the plan' })
  async updateReviewAiPolicy(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) schoolId: string,
    @Body() dto: UpdateReviewAiPolicyRequestDto,
  ): Promise<ReviewAiPolicyResponseDto> {
    return this.commandBus.execute(
      new UpdateReviewAiPolicyCommand(
        schoolId,
        user.sub,
        dto.mode,
        dto.autoAcceptAfterHours,
        dto.samplePercent,
      ),
    );
  }

  @Get(':id/review-effort')
  @ApiOperation({ summary: 'Minutes per submission this school expects, by template (plan 81)' })
  @ApiResponse({ status: 200, type: ReviewEffortMinutesResponseDto })
  @ApiResponse({ status: 404, description: 'School not found' })
  async getReviewEffortMinutes(
    @Param('id', ParseUUIDPipe) schoolId: string,
  ): Promise<ReviewEffortMinutesResponseDto> {
    return this.queryBus.execute(new GetReviewEffortMinutesQuery(schoolId));
  }

  /** Set whole: a template left out of the body goes back to the factory value. */
  @Put(':id/review-effort')
  @ApiOperation({ summary: 'Set the minutes per submission this school expects (owner/admin)' })
  @ApiResponse({ status: 200, type: ReviewEffortMinutesResponseDto })
  @ApiResponse({ status: 403, description: 'Only owner or admin' })
  @ApiResponse({ status: 422, description: 'A template code or a figure out of shape' })
  async updateReviewEffortMinutes(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) schoolId: string,
    @Body() dto: UpdateReviewEffortMinutesRequestDto,
  ): Promise<ReviewEffortMinutesResponseDto> {
    return this.commandBus.execute(
      new UpdateReviewEffortMinutesCommand(schoolId, user.sub, dto.templates, dto.other ?? null),
    );
  }

  @Get(':id/seats')
  @ApiOperation({
    summary: 'Student seats of the school: used, limit, ceiling, state (plan 90, owner/admin/manager)',
    description:
      'Used = active STUDENT rows. `limit` / `ceiling` null = no limit (or the plan could not be read). ' +
      'State `warning` = over the limit within the 10 % grace, `full` = new learners are refused.',
  })
  @ApiResponse({ status: 200, type: SeatUsageResponseDto })
  @ApiResponse({ status: 403, description: 'Only owner, admin or manager' })
  @ApiResponse({ status: 404, description: 'School not found' })
  async getSeats(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) schoolId: string,
  ): Promise<SeatUsageResponseDto> {
    return this.queryBus.execute(new GetSchoolSeatsQuery(schoolId, user.sub));
  }

  @Get(':id/users/lookup')
  @ApiOperation({
    summary: 'Whether an e-mail address has an account — for adding someone to the school (plan 90, session 16 remark 4)',
    description:
      'Owner (SOLO included), admin, manager or teacher of an active school. Each call counts against the caller: ' +
      'USER_LOOKUP_RATE_LIMIT (60) per USER_LOOKUP_RATE_WINDOW_MS (10 min). No role list in the answer.',
  })
  @ApiResponse({ status: 200, type: SchoolUserLookupResponseDto })
  @ApiResponse({ status: 403, description: 'Not one of the people who add others to this school' })
  @ApiResponse({ status: 404, description: 'School not found' })
  @ApiResponse({ status: 409, description: 'SCHOOL_NOT_ACTIVE' })
  @ApiResponse({ status: 429, description: 'LOOKUP_RATE_LIMITED with `retryAfterSeconds`' })
  async lookupUser(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) schoolId: string,
    @Query() dto: SchoolUserLookupRequestDto,
  ): Promise<SchoolUserLookupResponseDto> {
    return this.queryBus.execute(new LookupSchoolUserQuery(schoolId, user.sub, dto.email));
  }

  @Get(':id/assistant-access')
  @ApiOperation({ summary: 'Which students the school’s assistant answers on the school’s account (plan 83, owner/admin)' })
  @ApiResponse({ status: 200, type: AssistantAccessResponseDto })
  @ApiResponse({ status: 403, description: 'Only owner or admin' })
  @ApiResponse({ status: 404, description: 'School not found' })
  async getAssistantAccess(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) schoolId: string,
  ): Promise<AssistantAccessResponseDto> {
    return this.queryBus.execute(new GetAssistantAccessQuery(schoolId, user.sub));
  }

  @Put(':id/assistant-access')
  @ApiOperation({ summary: 'Set which students the school’s assistant answers on the school’s account (owner/admin)' })
  @ApiResponse({ status: 200, type: AssistantAccessResponseDto })
  @ApiResponse({ status: 403, description: 'Only owner or admin; FEATURE_NOT_ENTITLED — the plan has no ai.student_assist' })
  @ApiResponse({ status: 422, description: 'INVALID_ASSISTANT_ACCESS — a group or student that is not this school’s' })
  @ApiResponse({ status: 503, description: 'subscription-service could not confirm the plan' })
  async updateAssistantAccess(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) schoolId: string,
    @Body() dto: UpdateAssistantAccessRequestDto,
  ): Promise<AssistantAccessResponseDto> {
    return this.commandBus.execute(
      new UpdateAssistantAccessCommand(schoolId, user.sub, dto.mode, dto.groupIds, dto.studentIds),
    );
  }

  @Get(':id/ai-precheck')
  @ApiOperation({ summary: 'Whether learners may have a model check their work before handing it in (plan 84)' })
  @ApiResponse({ status: 200, type: AiPrecheckSettingsResponseDto })
  @ApiResponse({ status: 404, description: 'School not found' })
  async getAiPrecheckSettings(
    @Param('id', ParseUUIDPipe) schoolId: string,
  ): Promise<AiPrecheckSettingsResponseDto> {
    return this.queryBus.execute(new GetAiPrecheckSettingsQuery(schoolId));
  }

  @Put(':id/ai-precheck')
  @ApiOperation({ summary: 'Set whether learners may have a model check their work, and the limits (owner/admin)' })
  @ApiResponse({ status: 200, type: AiPrecheckSettingsResponseDto })
  @ApiResponse({ status: 403, description: 'Only owner or admin; FEATURE_NOT_ENTITLED — the plan has no ai.practice' })
  @ApiResponse({ status: 422, description: 'INVALID_AI_PRECHECK_SETTINGS — a limit out of range' })
  @ApiResponse({ status: 503, description: 'subscription-service could not confirm the plan' })
  async updateAiPrecheckSettings(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) schoolId: string,
    @Body() dto: UpdateAiPrecheckSettingsRequestDto,
  ): Promise<AiPrecheckSettingsResponseDto> {
    return this.commandBus.execute(
      new UpdateAiPrecheckSettingsCommand(
        schoolId,
        user.sub,
        dto.enabled,
        dto.perExerciseLimit,
        dto.perLearnerMonthlyCredits,
      ),
    );
  }

}
