import 'reflect-metadata';
import { ServiceUnavailableException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GUARDS_METADATA } from '@nestjs/common/constants.js';
import { PlacementGuard } from './placement.guard.js';
import { AccessDeniedException } from '../exceptions/access-denied.exception.js';
import { OrganizationServiceUnavailableException } from '../../infrastructure/clients/organization-service-unavailable.exception.js';
import type { VisibilityCheckerService } from '../../domain/services/visibility-checker.service.js';
import type { EntityResolverRegistry } from '../../infrastructure/registry/entity-resolver-registry.js';
import { ContainerItemController } from '../../../../modules/container/presentation/controllers/container-item.controller.js';
import { GrammarRuleController } from '../../../../modules/grammar-rule/presentation/controllers/grammar-rule.controller.js';
import { LessonController } from '../../../../modules/lesson/presentation/controllers/lesson.controller.js';

const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'bbbbbbbb-0000-5000-8000-000000000002';

function setUp(visible: string[] | Error, unknown: string[] = []) {
  const resolve = jest.fn((type: string, id: string) =>
    Promise.resolve(unknown.includes(id) ? null : { type, id }),
  );
  const canAccess = jest.fn((_user: unknown, entity: { id: string }) =>
    visible instanceof Error
      ? Promise.reject(visible)
      : Promise.resolve({ allowed: visible.includes(entity.id) }),
  );
  const guard = new PlacementGuard(
    new Reflector(),
    { canAccess } as unknown as VisibilityCheckerService,
    { resolve } as unknown as EntityResolverRegistry,
  );
  const ask = (handler: unknown, request: { params?: object; body?: object }) =>
    guard.canActivate({
      getHandler: () => handler,
      switchToHttp: () => ({
        getRequest: () => ({ params: {}, user: { userId: 'u-1' }, ...request }),
      }),
    } as unknown as ExecutionContext);
  return { ask, resolve, canAccess };
}

const addItem = ContainerItemController.prototype.addItem;
const setStages = LessonController.prototype.setListeningStages;

// Plan 91, 1.8-228: any id could be put into one's own course.
describe('PlacementGuard', () => {
  it('places what the caller may see and refuses what they may not', async () => {
    const { ask, resolve, canAccess } = setUp([A]);
    await expect(ask(addItem, { body: { itemType: 'lesson', itemId: A } })).resolves.toBe(true);
    expect(resolve).toHaveBeenCalledWith('lesson', A);
    expect(canAccess).toHaveBeenCalledWith({ userId: 'u-1' }, expect.anything(), 'view');
    await expect(ask(addItem, { body: { itemType: 'exercise', itemId: B } })).rejects.toThrow(
      AccessDeniedException,
    );
  });

  it('checks every exercise of a stage list', async () => {
    const { ask } = setUp([A]);
    await expect(
      ask(setStages, { body: { stages: [{ exerciseId: A }, { exerciseId: B }] } }),
    ).rejects.toThrow(AccessDeniedException);
  });

  it('leaves malformed input to validation and unknown ids to the handler', async () => {
    const { ask, canAccess } = setUp([], [A]);
    await expect(ask(addItem, { body: { itemType: 'lesson', itemId: 7 } })).resolves.toBe(true);
    await expect(ask(addItem, { body: { itemType: 'planet', itemId: B } })).resolves.toBe(true);
    await expect(ask(setStages, { body: { stages: 'x' } })).resolves.toBe(true);
    await expect(ask(setStages, { body: { stages: [null] } })).resolves.toBe(true);
    await expect(ask(addItem, {})).resolves.toBe(true);
    await expect(ask(addItem, { body: { itemType: 'lesson', itemId: A } })).resolves.toBe(true);
    expect(canAccess).not.toHaveBeenCalled();
  });

  it('answers 503 when the right cannot be read', async () => {
    const { ask } = setUp(new OrganizationServiceUnavailableException());
    await expect(ask(addItem, { body: { itemType: 'lesson', itemId: A } })).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it.each([
    ['a course item', addItem, { body: { itemType: 'exercise', itemId: B } }],
    ['a stage', setStages, { body: { stages: [{ exerciseId: B }] } }],
    ['a video question', LessonController.prototype.setVideoQuestion, { body: { exerciseId: B } }],
    ['an exercise to a text', LessonController.prototype.linkExercise, { params: { exerciseId: B } }],
    ['a pool entry', GrammarRuleController.prototype.addPoolEntry, { body: { exerciseId: B } }],
  ])('guards %s', async (_name, handler, request) => {
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(PlacementGuard);
    await expect(setUp([]).ask(handler, request)).rejects.toThrow(AccessDeniedException);
  });
});
