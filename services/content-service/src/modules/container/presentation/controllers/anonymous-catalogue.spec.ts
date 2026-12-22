import 'reflect-metadata';
import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { AccessDeniedException } from '../../../../shared/access-control/presentation/exceptions/access-denied.exception.js';
import { Result } from '../../../../shared/kernel/result.js';
import { ContainerEntity } from '../../domain/entities/container.entity.js';
import { ContainerType } from '../../domain/value-objects/container-type.vo.js';
import { DifficultyLevel } from '../../domain/value-objects/difficulty-level.vo.js';
import { Visibility } from '../../domain/value-objects/visibility.vo.js';
import { AccessTier } from '../../domain/value-objects/access-tier.vo.js';
import { ContainerDomainError } from '../../domain/exceptions/container-domain.exceptions.js';
import { ContainerController } from './container.controller.js';
import { ContainerItemController } from './container-item.controller.js';
import type { AuthenticatedUser } from '../../../../infrastructure/auth/jwt-verifier.service.js';

/** A course as the public catalogue sees it; `published: false` leaves it a draft. */
function course(visibility: Visibility, published = true, id = 'c-1'): ContainerEntity {
  const created = ContainerEntity.create(
    {
      containerType: ContainerType.COURSE,
      targetLanguage: 'nb',
      baseLanguage: 'ru',
      difficultyLevel: DifficultyLevel.A1,
      title: 'Norsk',
      ownerUserId: 'owner-1',
      visibility,
      accessTier: AccessTier.PUBLIC_FREE,
    },
    id,
  );
  if (created.isFail) throw new Error('fixture');
  if (published) created.value.setCurrentPublishedVersionId('v-pub');
  return created.value;
}

const USER = { userId: 'u-1', roles: [] } as unknown as AuthenticatedUser;

function containerController(found: ContainerEntity | null, allowed = true) {
  const answer = (q: object): unknown => {
    const name = q.constructor.name;
    if (name === 'GetContainerTagsQuery') return new Map();
    if (!found) return Result.fail(ContainerDomainError.CONTAINER_NOT_FOUND);
    if (name === 'GetContainerQuery') return Result.ok({ container: found, localizations: [] });
    return Result.ok(found);
  };
  const execute = jest.fn((q: object) => Promise.resolve(answer(q)));
  const canAccess = jest.fn().mockResolvedValue({ allowed, reason: allowed ? undefined : 'x' });
  const resolve = jest.fn().mockResolvedValue({ id: 'c-1' });
  const controller = new ContainerController(
    {} as never,
    { execute } as never,
    { canAccess } as never,
    { resolve } as never,
  );
  return { controller, canAccess };
}

describe('container card by slug or id, nobody signed in (plan 91, 1.8-156)', () => {
  it('answers a public published course', async () => {
    const { controller } = containerController(course(Visibility.PUBLIC));

    await expect(controller.findBySlug('norsk', null)).resolves.toMatchObject({ id: 'c-1' });
    await expect(controller.findOne('c-1', null)).resolves.toMatchObject({ id: 'c-1' });
  });

  it.each([
    ['a private course', course(Visibility.PRIVATE)],
    ['a public course never published', course(Visibility.PUBLIC, false)],
  ])('refuses %s with 401', async (_why, found) => {
    const { controller } = containerController(found);

    await expect(controller.findBySlug('norsk', null)).rejects.toThrow(UnauthorizedException);
    await expect(controller.findOne('c-1', null)).rejects.toThrow(UnauthorizedException);
  });

  it('an unknown slug stays 404', async () => {
    const { controller } = containerController(null);

    await expect(controller.findBySlug('nope', null)).rejects.toThrow(NotFoundException);
  });
});

describe('container card by slug, signed in', () => {
  it('runs the view check it used to skip', async () => {
    const { controller, canAccess } = containerController(course(Visibility.PRIVATE), false);

    await expect(controller.findBySlug('norsk', USER)).rejects.toThrow(AccessDeniedException);
    expect(canAccess).toHaveBeenCalledWith(USER, { id: 'c-1' }, 'view');
  });
});

describe('syllabus of a version, nobody signed in (plan 91, 1.8-156)', () => {
  function itemController(found: ContainerEntity) {
    const execute = jest
      .fn()
      .mockResolvedValue(Result.ok({ items: [], titles: new Map(), learningGoals: new Map() }));
    const findById = jest.fn().mockResolvedValue(found);
    return new ContainerItemController({} as never, { execute } as never, { findById } as never);
  }

  it('answers the published version of an open course', async () => {
    const controller = itemController(course(Visibility.PUBLIC));

    await expect(controller.findAll('c-1', 'v-pub', null)).resolves.toEqual([]);
  });

  it('refuses a draft version of the same course', async () => {
    const controller = itemController(course(Visibility.PUBLIC));

    await expect(controller.findAll('c-1', 'v-draft', null)).rejects.toThrow(UnauthorizedException);
  });

  it('refuses a course outside the public catalogue', async () => {
    const controller = itemController(course(Visibility.SHARED));

    await expect(controller.findAll('c-1', 'v-pub', null)).rejects.toThrow(UnauthorizedException);
  });
});

describe('catalogue list: free lessons of a course (plan 91, OQ-153 (б))', () => {
  function module(): ContainerEntity {
    const created = ContainerEntity.create(
      {
        containerType: ContainerType.MODULE,
        targetLanguage: 'nb',
        baseLanguage: 'ru',
        difficultyLevel: DifficultyLevel.A1,
        title: 'Kapittel 1',
        ownerUserId: 'owner-1',
        visibility: Visibility.PUBLIC,
        accessTier: AccessTier.PUBLIC_FREE,
      },
      'm-1',
    );
    if (created.isFail) throw new Error('fixture');
    created.value.setCurrentPublishedVersionId('v-mod');
    return created.value;
  }

  function listController(items: ContainerEntity[], counts: Map<string, number>) {
    const execute = jest.fn((q: object) => {
      const name = q.constructor.name;
      if (name === 'GetContainerTagsQuery') return Promise.resolve(new Map());
      if (name === 'GetFreeLessonCountsQuery') return Promise.resolve(counts);
      return Promise.resolve({ items, total: items.length, page: 1, limit: 20, totalPages: 1 });
    });
    const controller = new ContainerController(
      {} as never,
      { execute } as never,
      {} as never,
      {} as never,
    );
    return { controller, execute };
  }

  it('asks once for the published courses of the page and prints the count on each', async () => {
    const draft = course(Visibility.PUBLIC, false, 'c-2');
    const { controller, execute } = listController(
      [course(Visibility.PUBLIC), module(), draft],
      new Map([['c-1', 3]]),
    );

    const page = await controller.findAll({} as never, null);

    const asked = execute.mock.calls
      .map(([q]) => q)
      .filter((q) => q.constructor.name === 'GetFreeLessonCountsQuery');
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ courses: [{ courseId: 'c-1', publishedVersionId: 'v-pub' }] });
    expect(page.items.map((i) => i.freeLessonCount)).toEqual([3, null, null]);
  });
});
