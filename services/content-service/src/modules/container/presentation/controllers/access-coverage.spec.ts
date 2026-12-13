import 'reflect-metadata';
import { GUARDS_METADATA } from '@nestjs/common/constants.js';
import { InternalAuthGuard } from '../../../../common/guards/internal-auth.guard.js';
import { IS_OPTIONAL_AUTH_KEY } from '../../../../common/decorators/optional-auth.decorator.js';
import {
  ACCESS_REQUIREMENT_KEY,
  type AccessRequirement,
} from '../../../../shared/access-control/presentation/decorators/require-access.decorator.js';
import { TaggableEntityType } from '../../../../shared/access-control/domain/types/taggable-entity-type.js';
import {
  mutatingRoutes,
  unguardedRoutes,
  type ControllerClass,
} from '../../../../shared/access-control/presentation/testing/route-access.js';
import { ContainerController } from './container.controller.js';
import { ContainerItemController } from './container-item.controller.js';
import { ContainerSectionController } from './container-section.controller.js';
import { ContainerVersionController } from './container-version.controller.js';

/** Method names that deliberately carry no entity-level requirement. */
const EXEMPT: Record<string, string[]> = {
  // Creating a container: there is no entity to authorize against yet.
  ContainerController: ['create'],
  // Service-to-service call: no user to authorize, InternalAuthGuard checks the
  // x-internal-token instead (asserted below).
  ContainerVersionController: ['archive'],
};

const CONTROLLERS: Array<[string, ControllerClass]> = [
  ['ContainerController', ContainerController],
  ['ContainerItemController', ContainerItemController],
  ['ContainerSectionController', ContainerSectionController],
  ['ContainerVersionController', ContainerVersionController],
];

describe('container write routes', () => {
  it.each(CONTROLLERS)(
    'every mutating route of %s declares an access requirement',
    (name, controller) => {
      expect(unguardedRoutes(controller, EXEMPT[name])).toEqual([]);
    },
  );

  it('finds the routes it claims to check', () => {
    // Guards against the reflection above silently matching nothing, which
    // would make every assertion here pass on an empty list.
    expect(mutatingRoutes(ContainerVersionController)).toEqual(
      expect.arrayContaining(['publish', 'cancelDraft']),
    );
  });

  /**
   * The one exempt write route. It was once @Public() and nothing else, so anyone
   * without a token could archive a version; the internal guard is what closes it.
   */
  it('gates archiving a version with the internal token', () => {
    const handler = Object.getOwnPropertyDescriptor(ContainerVersionController.prototype, 'archive')
      ?.value as object;
    const guards = Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[] | undefined;

    expect(guards).toContain(InternalAuthGuard);
  });

  /**
   * A read route whose whole answer is "yes", which other services then act on. Demoted
   * to 'view' it would tell every enrolled learner they may mark their classmates' work,
   * and no test elsewhere would notice: the route would keep returning 200.
   */
  it('answers the edit-access question about editing, not viewing', () => {
    const handler = Object.getOwnPropertyDescriptor(
      ContainerController.prototype,
      'checkEditAccess',
    )?.value as object;
    const requirement = Reflect.getMetadata(ACCESS_REQUIREMENT_KEY, handler) as
      | AccessRequirement
      | undefined;

    expect(requirement).toEqual({
      action: 'edit',
      options: { entityType: TaggableEntityType.CONTAINER },
    });
  });
});

describe('routes open to a visitor who has not signed in (plan 91, 1.8-156)', () => {
  /** Every handler of the four controllers that carries @OptionalAuth(). */
  function optionalRoutes(): string[] {
    return CONTROLLERS.flatMap(([name, controller]) =>
      Object.getOwnPropertyNames(controller.prototype)
        .filter((method) => {
          const handler = Object.getOwnPropertyDescriptor(controller.prototype, method)?.value;
          return (
            typeof handler === 'function' && Reflect.getMetadata(IS_OPTIONAL_AUTH_KEY, handler)
          );
        })
        .map((method) => `${name}.${method}`),
    );
  }

  /**
   * Exactly the reads of the public catalogue: the list, the card by slug or id, and the
   * syllabus. A write marked by mistake would let anyone without a token reach its handler.
   */
  it('are the catalogue reads and nothing else', () => {
    expect(optionalRoutes().sort()).toEqual([
      'ContainerController.findAll',
      'ContainerController.findBySlug',
      'ContainerController.findOne',
      'ContainerItemController.findAll',
    ]);
  });
});
