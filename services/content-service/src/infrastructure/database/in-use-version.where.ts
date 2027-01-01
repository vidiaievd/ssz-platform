import type { Prisma } from '../../../generated/prisma/client.js';

/**
 * A version that keeps the material it holds from being deleted: released once (`DEPRECATED`
 * may be rolled back to) and its container still there. A deleted container never comes back,
 * so its versions hold nothing (plan 91, 1.8-229).
 */
export const IN_USE_VERSION = {
  status: { in: ['PUBLISHED', 'DEPRECATED'] },
  container: { deletedAt: null },
} satisfies Prisma.ContainerVersionWhereInput;
