import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Inject } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { isUUID } from 'class-validator';
import { Public } from '../../../../common/decorators/public.decorator.js';
import { InternalAuthGuard } from '../../../../common/guards/internal-auth.guard.js';
import { GetSchoolQuery } from '../../application/queries/get-school/get-school.query.js';
import { ListSchoolTeachersQuery } from '../../application/queries/list-school-teachers/list-school-teachers.query.js';
import {
  SCHOOL_REPOSITORY,
  type ISchoolRepository,
} from '../../domain/repositories/school.repository.interface.js';
import {
  SCHOOL_GROUP_REPOSITORY,
  type ISchoolGroupRepository,
} from '../../domain/repositories/school-group.repository.interface.js';
import type { SchoolDto, SchoolTeacherDto } from '../../application/dto/school.dto.js';

import { schoolHoldsRoles, type SchoolStatus } from '../../domain/school-access.policy.js';

interface MemberRoleResponse {
  schoolId: string;
  userId: string;
  role: string;
  /**
   * Where the school stands (plan 90, phase 5): `active`, or `suspended` — read only, the caller
   * refuses changes. A closed or purged school has no members to answer for (404).
   */
  schoolStatus: SchoolStatus;
}

interface BatchMemberRoleResponse {
  results: MemberRoleResponse[];
}

@ApiExcludeController()
@Public()
@UseGuards(InternalAuthGuard)
@Controller('internal/schools')
export class InternalController {
  constructor(
    private readonly queryBus: QueryBus,
    @Inject(SCHOOL_GROUP_REPOSITORY)
    private readonly groupRepository: ISchoolGroupRepository,
    @Inject(SCHOOL_REPOSITORY)
    private readonly schoolRepository: ISchoolRepository,
  ) {}

  /**
   * Returns the school role of a specific user within a specific school.
   * Used by Content Service and Learning Service for permission checks.
   *
   * **The owner is not on the roster.** Ownership lives in `schools.ownerId` and creating
   * a school writes no `school_members` row for its owner, so a lookup that reads only
   * the roster answers "nobody" about the one person who answers for everything. Read
   * live: an owner assigning homework to their own group got a 403 saying they were not
   * a teacher of their own school.
   *
   * Returns 404 when the user is neither a member nor the owner, and for everyone once the
   * school is closed or purged (plan 90, phase 5): nobody holds a role in an archive.
   * `schoolStatus` tells a caller a suspended school is read only.
   */
  @Get(':schoolId/members/:userId/role')
  async getMemberRole(
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<MemberRoleResponse> {
    // Load school using system context (no actor restriction for internal calls)
    const school: SchoolDto = await this.queryBus.execute(
      new GetSchoolQuery(schoolId, userId),
    );

    const role = roleIn(school, userId);
    if (!role) {
      throw new NotFoundException(`User ${userId} is not a member of school ${schoolId}`);
    }

    return { schoolId, userId, role, schoolStatus: school.status };
  }

  /**
   * Where a school stands, for a service that must refuse work in a school which is not `active`
   * (plan 90, phase 5, step 7: exercise-engine's attempts and review). Any status is answered —
   * `closed` and `purged` too — and an unknown school is 404.
   */
  @Get(':schoolId/status')
  async getSchoolStatus(
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
  ): Promise<{ schoolId: string; status: SchoolStatus }> {
    const status = await this.schoolRepository.findStatus(schoolId);
    if (status === null) throw new NotFoundException(`School ${schoolId} not found`);
    return { schoolId, status };
  }

  /**
   * The courses this school's groups teach each of the asked learners; a learner in no group is
   * absent. analytics-service decides with it what a teacher may see of a learner (plan 101, OQ-188).
   */
  @Post(':schoolId/group-courses')
  @HttpCode(200)
  async getGroupCourses(
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Body() dto: { userIds?: string[] },
  ): Promise<{ learners: Array<{ userId: string; courseIds: string[] }> }> {
    const userIds = dto.userIds ?? [];
    if (userIds.length > 500 || !userIds.every((id) => isUUID(id))) {
      throw new BadRequestException('At most 500 user ids per request');
    }
    if (userIds.length === 0) return { learners: [] };

    const taught = await this.groupRepository.findTaughtCourses(schoolId, userIds);
    return { learners: [...taught].map(([userId, courseIds]) => ({ userId, courseIds })) };
  }

  /**
   * Returns all member userIds in a school group.
   * Used by Learning Service for bulk group assignment creation.
   */
  @Get(':schoolId/groups/:groupId/members')
  async getGroupMembers(
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ): Promise<{ userIds: string[] }> {
    const group = await this.groupRepository.findById(groupId);
    if (!group || group.isDeleted || group.schoolId !== schoolId) {
      throw new NotFoundException(`Group ${groupId} not found in school ${schoolId}`);
    }
    return { userIds: group.memberUserIds };
  }

  /**
   * Returns a group's scheduling-relevant fields.
   * Used by Scheduling Service to verify group/school ownership and term dates.
   */
  @Get(':schoolId/groups/:groupId')
  async getGroup(
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ): Promise<{
    id: string;
    schoolId: string;
    name: string;
    startDate: string | null;
    endDate: string | null;
    status: string;
    lang: string | null;
    courseId: string | null;
    workspaceKind: 'SCHOOL' | 'SOLO';
  }> {
    const [group, school] = await Promise.all([
      this.groupRepository.findById(groupId),
      this.schoolRepository.findById(schoolId),
    ]);
    if (!group || group.isDeleted || group.schoolId !== schoolId) {
      throw new NotFoundException(`Group ${groupId} not found in school ${schoolId}`);
    }
    return {
      id: group.id,
      schoolId: group.schoolId,
      name: group.name,
      startDate: group.startDate?.toISOString() ?? null,
      endDate: group.endDate?.toISOString() ?? null,
      status: group.status,
      lang: group.lang ?? null,
      // scheduling-service plans a group's sessions from the course it is taught
      // from, so the course has to travel with the group.
      courseId: group.courseId ?? null,
      // A school's teaching plan is written by a person in the planner; a private tutor
      // has no planner, so scheduling derives theirs from the course. It has to be told
      // which kind of workspace this group belongs to before it may do that.
      workspaceKind: school?.isSolo ? 'SOLO' : 'SCHOOL',
    };
  }

  /**
   * The language the school explains in — a code as the school set it (`ru`, `uk`), or
   * null when it never did. ai-service writes the remarks of a review draft in it (plan 79,
   * step 1.3) and falls back to the exercise's own label on null.
   */
  @Get(':schoolId/explanation-language')
  async getExplanationLanguage(
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
  ): Promise<{ schoolId: string; language: string | null }> {
    const school = await this.schoolRepository.findById(schoolId);
    if (!school) throw new NotFoundException(`School ${schoolId} not found`);
    return { schoolId, language: school.defaultExplanationLanguage?.trim() || null };
  }

  /**
   * The school's teachers with their workload attributes — the public
   * `schools/:id/teachers` list, for a service rather than a person.
   *
   * Scheduling's command centre, substitute ranking and availability read this. They
   * used to call the public route with the internal token as a Bearer, which the JWT
   * guard refused, so every school's teacher list came back empty and read as "no
   * teachers" rather than as an error.
   */
  @Get(':schoolId/teachers')
  async listSchoolTeachers(
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
  ): Promise<SchoolTeacherDto[]> {
    return this.queryBus.execute(new ListSchoolTeachersQuery(null, schoolId));
  }

  /**
   * Returns a group's assigned teachers (primary/co-primary/substitute).
   * Used by Scheduling Service to find the primary teacher for lesson generation.
   */
  @Get(':schoolId/groups/:groupId/teachers')
  async getGroupTeachers(
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ): Promise<Array<{ userId: string; role: string; fromDate: string | null; toDate: string | null }>> {
    const group = await this.groupRepository.findById(groupId);
    if (!group || group.isDeleted || group.schoolId !== schoolId) {
      throw new NotFoundException(`Group ${groupId} not found in school ${schoolId}`);
    }
    return group.teachers.map((t) => ({
      userId: t.userId,
      role: t.role,
      fromDate: t.fromDate?.toISOString() ?? null,
      toDate: t.toDate?.toISOString() ?? null,
    }));
  }

  /**
   * Returns the teachers of every group currently teaching the given course
   * (as its main material or an additional material), across all of the
   * school's groups. Used by Content Service to show "assigned teacher" on
   * the authoring inspector — a module's assigned teacher is derived from
   * the group(s) teaching its course, not a separate per-module assignment
   * (plan 29 BE4.2).
   */
  @Get(':schoolId/courses/:courseId/teachers')
  async getCourseTeachers(
    @Param('schoolId', ParseUUIDPipe) schoolId: string,
    @Param('courseId', ParseUUIDPipe) courseId: string,
  ): Promise<
    Array<{ groupId: string; groupName: string; userId: string; role: string }>
  > {
    const groups = await this.groupRepository.findByCourseId(schoolId, courseId);
    return groups.flatMap((group) =>
      group.teachers.map((t) => ({
        groupId: group.id,
        groupName: group.name,
        userId: t.userId,
        role: t.role,
      })),
    );
  }

  /**
   * Batch lookup of school roles for multiple (schoolId, userId) pairs.
   * Query: ?schoolIds=id1,id2&userId=id
   * Returns only found memberships — missing pairs are omitted.
   */
  @Get('members-batch')
  async getMemberRolesBatch(
    @Query('userId') userId: string,
    @Query('schoolIds') schoolIds: string,
  ): Promise<BatchMemberRoleResponse> {
    const ids = schoolIds ? schoolIds.split(',').filter(Boolean) : [];
    const results: MemberRoleResponse[] = [];

    for (const schoolId of ids) {
      try {
        const school: SchoolDto = await this.queryBus.execute(
          new GetSchoolQuery(schoolId, userId),
        );
        const role = roleIn(school, userId);
        if (role) results.push({ schoolId, userId, role, schoolStatus: school.status });
      } catch {
        // School not found or user not a member — skip
      }
    }

    return { results };
  }
}

/**
 * The user's role in the school, owner included, or null — for a stranger, and for everyone in a
 * school that holds no roles any more (closed or purged, plan 90, phase 5).
 */
function roleIn(school: SchoolDto, userId: string): string | null {
  if (!schoolHoldsRoles(school.status)) return null;
  // A roster row wins over ownership: an owner who also sits on the roster has whatever
  // role was written there, and nothing here should quietly promote them.
  const member = school.members.find((m) => m.userId === userId);
  return member?.role ?? (school.ownerId === userId ? 'OWNER' : null);
}
