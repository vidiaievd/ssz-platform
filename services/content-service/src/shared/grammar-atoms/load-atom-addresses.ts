import { isCatalogAtomKey } from '@ssz/contracts';
import { isUUID } from 'class-validator';
import type { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { AtomAddresses } from './atom-address.js';

/**
 * Where a set of written grammar atom ids goes. Retired course atoms are read too: exercises still
 * address them, and their link is what leads those answers to the catalogue (plan 101, step 11).
 */
export async function loadAtomAddresses(
  prisma: Pick<PrismaService, 'grammarRuleAtom' | 'grammarCatalogAtom'>,
  writtenIds: readonly string[],
): Promise<AtomAddresses> {
  const uuids = [...new Set(writtenIds.filter((id) => isUUID(id)))];
  const linked =
    uuids.length === 0
      ? []
      : await prisma.grammarRuleAtom.findMany({
          where: { id: { in: uuids }, catalogAtomId: { not: null } },
          select: { id: true, catalogAtomId: true },
        });

  const links = new Map<string, string>();
  for (const atom of linked)
    if (atom.catalogAtomId !== null) links.set(atom.id, atom.catalogAtomId);

  const keys = [...new Set([...links.values(), ...writtenIds.filter(isCatalogAtomKey)])];
  if (keys.length === 0) return AtomAddresses.NONE;

  const replaced = await prisma.grammarCatalogAtom.findMany({
    where: { id: { in: keys }, replacedById: { not: null } },
    select: { id: true, replacedById: true },
  });
  const replacements = new Map<string, string>();
  for (const atom of replaced) {
    if (atom.replacedById !== null) replacements.set(atom.id, atom.replacedById);
  }
  return new AtomAddresses(links, replacements);
}
