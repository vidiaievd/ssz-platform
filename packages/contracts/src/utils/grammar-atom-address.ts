import { isCatalogAtomKey } from '../enums/grammar-atom.js';
import type {
  GrammarAtomAddressChangedPayload,
  GrammarAtomAddressChangeReason,
} from '../events/content/index.js';

/**
 * How a consumer that keeps knowledge by grammar atom follows `content.grammar_atom.address_changed`
 * (plan 101, Р5). One rule for learning-service and analytics-service: a card and the evidence
 * behind it that moved differently would never meet again.
 */

const GRAMMAR_RULE_ATOM = 'grammar_rule_atom';

/**
 * Where ids lead now: old id → the key its answers go to, `null` for a course atom that was linked
 * once and answers for itself again. An id without an entry leads to itself.
 */
export type GrammarAtomAliases = ReadonlyMap<string, string | null>;

/** The fields of a target or a flagged atom that make its address. */
export interface AtomAddress {
  atomType: string;
  atomId: string;
  courseAtomId?: string;
}

/** The ids whose aliases `currentAddress` needs for these targets. */
export function aliasIdsOf(targets: readonly AtomAddress[]): string[] {
  const ids = new Set<string>();
  for (const target of targets) {
    if (target.atomType !== GRAMMAR_RULE_ATOM) continue;
    ids.add(target.atomId);
    if (target.courseAtomId) ids.add(target.courseAtomId);
  }
  return [...ids];
}

/**
 * The target under the address it has today. An attempt keeps the address it was opened with, and
 * may be handed in after the course atom was linked, linked elsewhere or unlinked. So the course
 * atom is asked first — it knows where it leads now, the snapshotted key does not.
 */
export function currentAddress<T extends AtomAddress>(target: T, aliases: GrammarAtomAliases): T {
  if (target.atomType !== GRAMMAR_RULE_ATOM) return target;

  const courseAtomId =
    target.courseAtomId ?? (isCatalogAtomKey(target.atomId) ? undefined : target.atomId);
  if (courseAtomId !== undefined && aliases.has(courseAtomId)) {
    const key = aliases.get(courseAtomId) ?? null;
    if (key !== null) return { ...target, atomId: key, courseAtomId };
    const { courseAtomId: _unlinked, ...rest } = target;
    return { ...rest, atomId: courseAtomId } as T;
  }

  const successor = aliases.get(target.atomId) ?? null;
  return successor === null ? target : { ...target, atomId: successor };
}

/**
 * The targets of one piece of work under today's addresses. Two that turn out to be one fact become
 * one, and `focus` wins over `context` — as content does for a new attempt.
 */
export function currentTargets<T extends AtomAddress & { role: string | null }>(
  targets: readonly T[],
  aliases: GrammarAtomAliases,
): T[] {
  const out = new Map<string, T>();
  for (const target of targets) {
    const moved = currentAddress(target, aliases);
    const key = `${moved.atomType}|${moved.atomId}`;
    const kept = out.get(key);
    if (kept === undefined || (kept.role !== 'focus' && moved.role === 'focus')) out.set(key, moved);
  }
  return [...out.values()];
}

/**
 * The atoms of one `atoms_flagged` letter under today's addresses. Two that turn out to be one fact
 * become one, and it is a target of the exercise if either was: the hand-in rated that fact already.
 */
export function currentFlags<T extends AtomAddress & { inExerciseTargets: boolean }>(
  atoms: readonly T[],
  aliases: GrammarAtomAliases,
): T[] {
  const out = new Map<string, T>();
  for (const atom of atoms) {
    const moved = currentAddress(atom, aliases);
    const key = `${moved.atomType}|${moved.atomId}`;
    const kept = out.get(key);
    if (kept === undefined || (!kept.inExerciseTargets && moved.inExerciseTargets)) out.set(key, moved);
  }
  return [...out.values()];
}

export interface GrammarAtomAddressChange {
  from: string;
  to: string | null;
  reason: GrammarAtomAddressChangeReason;
  changedAt: Date;
}

/** The payload as a consumer may act on it, or null when it is malformed. */
export function readAddressChange(payload: unknown): GrammarAtomAddressChange | null {
  const p = payload as Partial<GrammarAtomAddressChangedPayload> | null | undefined;
  if (!p || typeof p.from !== 'string' || p.from.length === 0) return null;
  if (typeof p.changedAt !== 'string') return null;
  const changedAt = new Date(p.changedAt);
  if (Number.isNaN(changedAt.getTime())) return null;

  if (p.reason === 'unlinked') {
    if (p.to !== null || isCatalogAtomKey(p.from)) return null;
    return { from: p.from, to: null, reason: p.reason, changedAt };
  }
  if (!isCatalogAtomKey(p.to) || p.to === p.from) return null;
  if (p.reason === 'replaced') {
    if (!isCatalogAtomKey(p.from)) return null;
  } else if (p.reason === 'linked' || p.reason === 'relinked') {
    if (isCatalogAtomKey(p.from)) return null;
  } else {
    return null;
  }
  return { from: p.from, to: p.to, reason: p.reason, changedAt };
}

export interface StoredAtomAlias {
  /** `null` — unlinked. The row stays, or a late `linked` would bring the alias back. */
  toId: string | null;
  changedAt: Date;
}

export interface AddressChangePlan {
  /** The alias to store for `from`; `null` leaves the stored one, which is newer. */
  alias: StoredAtomAlias | null;
  /** Aliases that led to `from` lead to `alias.toId` from now on. */
  repoint: boolean;
  /** Where knowledge kept under `from` moves; `null` leaves it. */
  moveTo: string | null;
  /** A card hidden by a merge under `from` comes back. */
  restoreHidden: boolean;
}

/**
 * What one address change does. The outbox keeps no order, so an event older than the stored alias
 * does not touch it.
 *
 * A late `linked` or `replaced` still moves the knowledge while `from` leads elsewhere: a
 * `relinked` that overtook it moved nothing, and nothing has been written under `from` since. After
 * an unlink `from` answers for itself again, and what is there stays.
 */
export function planAddressChange(
  change: GrammarAtomAddressChange,
  /** The alias of `change.from`. */
  stored: StoredAtomAlias | null,
  /** The alias of `change.to`: the key may have been replaced before this event arrived. */
  target: StoredAtomAlias | null,
): AddressChangePlan {
  const to = change.to === null ? null : (target?.toId ?? change.to);
  const stale = stored !== null && change.changedAt.getTime() < stored.changedAt.getTime();
  const moves = change.reason === 'linked' || change.reason === 'replaced';

  return {
    alias: stale ? null : { toId: to, changedAt: change.changedAt },
    repoint: !stale && change.reason === 'replaced',
    moveTo: moves && !(stale && stored.toId === null) && to !== change.from ? to : null,
    restoreHidden: !stale && change.reason === 'unlinked',
  };
}
