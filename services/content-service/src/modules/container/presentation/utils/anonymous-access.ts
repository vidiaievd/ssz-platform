import { UnauthorizedException } from '@nestjs/common';
import type { ContainerEntity } from '../../domain/entities/container.entity.js';

/**
 * An anonymous caller reads only the public catalogue (ContainerEntity.isOpenToAnonymous,
 * plan 91, 1.8-156). Anything else is 401, not 404: the course exists, signing in may open it.
 */
export function assertOpenToAnonymous(container: ContainerEntity): void {
  if (!container.isOpenToAnonymous) {
    throw new UnauthorizedException('Sign in to view this container');
  }
}
