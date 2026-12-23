import { isCatalogAtomKey } from '@ssz/contracts';

/**
 * The address a grammar atom goes out under (plan 101, Р4). The one rule every exit uses — the
 * attempt envelope, the internal coverage, the model's catalogue — because learning-service and
 * ai-service match these ids as strings: two exits that disagree lose the learner's knowledge
 * without an error anywhere.
 */
export interface PublicAtomAddress {
  /** The catalogue key of a linked atom, else the course atom's own uuid. */
  atomId: string;
  /** The course atom behind a catalogue key; absent when `atomId` is what was written. */
  courseAtomId?: string;
}

export function publicAddress(writtenId: string, catalogAtomId: string | null): PublicAtomAddress {
  if (catalogAtomId === null) return { atomId: writtenId };
  // An address written straight on the catalogue has no course atom behind it.
  if (isCatalogAtomKey(writtenId)) return { atomId: catalogAtomId };
  return { atomId: catalogAtomId, courseAtomId: writtenId };
}

/** What is known about a set of written ids; an id it was not asked about goes out as it is. */
export class AtomAddresses {
  static readonly NONE = new AtomAddresses(new Map(), new Map());

  constructor(
    /** Course atom uuid → the key it is linked to, retired atoms included. */
    private readonly links: ReadonlyMap<string, string>,
    /** Replaced catalogue key → its successor. One hop: the seed keeps every target alive. */
    private readonly replacements: ReadonlyMap<string, string>,
  ) {}

  /** The living catalogue key behind a written id, or null for a course atom without a link. */
  catalogKeyOf(writtenId: string): string | null {
    const key = isCatalogAtomKey(writtenId) ? writtenId : (this.links.get(writtenId) ?? null);
    return key === null ? null : (this.replacements.get(key) ?? key);
  }

  of(writtenId: string): PublicAtomAddress {
    return publicAddress(writtenId, this.catalogKeyOf(writtenId));
  }
}

interface WrittenTarget {
  itemKey: string | null;
  atomType: string;
  atomId: string;
  role: string;
}

const GRAMMAR = 'grammar_rule_atom';
const FOCUS = 'focus';

/**
 * An exercise's targets as they go out. Two addresses of one item that turn out to be one fact
 * become one — it would be rated twice otherwise — and `focus` wins over `context`. Words and
 * sounds pass untouched.
 */
export function toPublicTargets<T extends WrittenTarget>(
  targets: readonly T[],
  addresses: AtomAddresses,
): Array<T & { courseAtomId?: string }> {
  const out = new Map<string, T & { courseAtomId?: string }>();
  for (const target of targets) {
    const moved =
      target.atomType === GRAMMAR ? { ...target, ...addresses.of(target.atomId) } : target;
    const key = `${moved.itemKey ?? ''}|${moved.atomType}|${moved.atomId}`;
    const kept = out.get(key);
    if (kept === undefined || (kept.role !== FOCUS && moved.role === FOCUS)) out.set(key, moved);
  }
  return [...out.values()];
}
