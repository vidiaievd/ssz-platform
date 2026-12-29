import type { Logger } from '@nestjs/common';
import type { PrismaService } from '../../infrastructure/database/prisma.service.js';
import type { IStorageService } from '../../shared/application/ports/storage.port.js';

/**
 * An asset was deleted — or erased with its owner's account — while a worker was converting it
 * (plan 106, К3: a word's take is deleted the moment it is answered). The deletion could not
 * know the files the worker had yet to write, so the worker takes them away itself, and the job
 * is done: there is nothing to retry and nothing to announce.
 *
 * `variantKeys` — every key the worker might have written; deleting an absent one is allowed.
 */
export async function settleGoneAsset(
  deps: { storage: IStorageService; prisma: PrismaService; logger: Logger },
  gone: { assetId: string; jobId: string; variantKeys: readonly string[]; isPublic: boolean },
): Promise<void> {
  await Promise.all(
    gone.variantKeys.map((key) =>
      deps.storage.deleteObject(key, gone.isPublic).catch((err: unknown) => {
        deps.logger.warn(`Failed to delete storage object "${key}": ${err instanceof Error ? err.message : String(err)}`);
      }),
    ),
  );
  // `updateMany`: an erased account takes the job's row with it.
  await deps.prisma.processingJob.updateMany({
    where: { id: gone.jobId },
    data: { status: 'COMPLETED', completedAt: new Date(), lastError: 'asset deleted while it was processed' },
  });
  deps.logger.log(`Asset ${gone.assetId} was deleted while it was processed; its variants are gone too`);
}
