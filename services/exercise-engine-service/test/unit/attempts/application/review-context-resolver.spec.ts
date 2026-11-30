import { jest } from '@jest/globals';
import { ReviewContextResolver } from '../../../../src/modules/attempts/application/services/review-context-resolver.js';
import {
  ContentClientError,
  type ExercisePlacement,
  type IContentClient,
} from '../../../../src/shared/application/ports/content-client.port.js';
import {
  OrganizationClientError,
  type IOrganizationClient,
  type LearnerReviewContext,
} from '../../../../src/shared/application/ports/organization-client.port.js';
import { Result } from '../../../../src/shared/kernel/result.js';

// Plan 59 §3 phase 3.2 (the learner's workspace first) and plan 91 finding 1.8-2 (a public
// course makes nobody a learner of the school that owns it).

const USER_ID = 'learner-1';
const EXERCISE_ID = 'exercise-1';
const PUBLISHER_ID = 'school-publisher';
const ROSTER_SCHOOL_ID = 'school-roster';

function placement(overrides: Partial<ExercisePlacement> = {}): ExercisePlacement {
  return {
    containerId: 'course-1',
    containerTitle: 'Norsk på jobb — IT',
    moduleId: 'module-1',
    moduleTitle: 'Leksjon 1',
    exerciseTitle: 'Skriv et kort retrospektiv-notat',
    ownerSchoolId: PUBLISHER_ID,
    ownerUserId: 'author-1',
    visibility: 'school_private',
    ...overrides,
  };
}

function resolverWith(
  placed: Result<ExercisePlacement, ContentClientError>,
  learner: Result<LearnerReviewContext, OrganizationClientError>,
) {
  const content = { getExercisePlacement: jest.fn(async () => placed) } as unknown as IContentClient;
  const resolveLearnerReviewContext = jest.fn(async () => learner);
  const organization = { resolveLearnerReviewContext } as unknown as IOrganizationClient;
  return { resolver: new ReviewContextResolver(content, organization), resolveLearnerReviewContext };
}

const NO_ROSTER = Result.ok<LearnerReviewContext, OrganizationClientError>({
  schoolId: null,
  groupId: null,
  groupName: null,
});

describe('ReviewContextResolver', () => {
  it("puts a learner on no roster into the owner school of a school's own course", async () => {
    const { resolver } = resolverWith(Result.ok(placement()), NO_ROSTER);

    const context = await resolver.resolve(USER_ID, EXERCISE_ID);

    expect(context.schoolId).toBe(PUBLISHER_ID);
  });

  it("keeps a learner without a school on their own on a publisher's public course", async () => {
    const { resolver } = resolverWith(Result.ok(placement({ visibility: 'public' })), NO_ROSTER);

    const context = await resolver.resolve(USER_ID, EXERCISE_ID);

    expect(context.schoolId).toBeNull();
    expect(context.groupId).toBeNull();
    expect(context.containerId).toBe('course-1');
  });

  it('keeps the school organization answers for a roster learner on a public course', async () => {
    const { resolver, resolveLearnerReviewContext } = resolverWith(
      Result.ok(placement({ visibility: 'public' })),
      Result.ok({ schoolId: ROSTER_SCHOOL_ID, groupId: 'group-1', groupName: 'B1 kveld' }),
    );

    const context = await resolver.resolve(USER_ID, EXERCISE_ID);

    expect(context.schoolId).toBe(ROSTER_SCHOOL_ID);
    expect(context.groupId).toBe('group-1');
    // The owner still travels as a hint — it breaks ties between a learner's groups.
    expect(resolveLearnerReviewContext).toHaveBeenCalledWith(USER_ID, {
      courseId: 'course-1',
      preferredSchoolId: PUBLISHER_ID,
      preferredTeacherId: 'author-1',
    });
  });

  it('keeps the old fallback when content answers without a visibility (an older image)', async () => {
    const { visibility: _omitted, ...older } = placement();
    const { resolver } = resolverWith(Result.ok(older as ExercisePlacement), NO_ROSTER);

    const context = await resolver.resolve(USER_ID, EXERCISE_ID);

    expect(context.schoolId).toBe(PUBLISHER_ID);
  });

  it('does not fall back to the owner of a public course when organization is down', async () => {
    const { resolver } = resolverWith(
      Result.ok(placement({ visibility: 'public' })),
      Result.fail(new OrganizationClientError(503, 'down')),
    );

    const context = await resolver.resolve(USER_ID, EXERCISE_ID);

    expect(context.schoolId).toBeNull();
  });

  it('leaves an exercise in no course without any school', async () => {
    const { resolver } = resolverWith(Result.fail(new ContentClientError(404, 'not placed')), NO_ROSTER);

    const context = await resolver.resolve(USER_ID, EXERCISE_ID);

    expect(context).toEqual({ schoolId: null, containerId: null, groupId: null, exercisePath: null });
  });
});
