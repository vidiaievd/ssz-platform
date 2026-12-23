import type { GrammarAtomAddressChangeReason } from '@ssz/contracts';
import { Result } from '../../../../shared/kernel/result.js';
import { GrammarRuleDomainError } from '../exceptions/grammar-rule-domain.exceptions.js';
import { AtomTrack } from '../value-objects/atom-track.vo.js';

/** A catalogue atom, as much of it as a link needs. */
export interface LinkableCatalogAtom {
  id: string;
  replacedById: string | null;
}

export interface CatalogLinkState {
  track: AtomTrack;
  /** `target_language` of the rule the atom belongs to. */
  ruleLanguage: string;
  /** The catalogue atom it is linked to now. */
  current: LinkableCatalogAtom | null;
}

export interface CatalogLinkChange {
  /** Whether the row has to be written at all. */
  write: boolean;
  /** Set when new answers go to another address than before: the event to send (Р5). */
  event: { to: string | null; reason: GrammarAtomAddressChangeReason } | null;
}

/** `nb:passive.s-form` belongs to `nb`; so does a rule in `nb` or `nb-NO`. */
export function catalogAtomFitsLanguage(catalogAtomId: string, ruleLanguage: string): boolean {
  const language = ruleLanguage.trim().toLowerCase().split(/[-_]/)[0];
  return catalogAtomId.split(':')[0] === language;
}

/**
 * What linking a course atom to `next` (`null` — taking the link off) changes, or why it is
 * refused (plan 101, step 10). Repeating a link already there changes nothing and is never
 * refused, so a script can run twice.
 *
 * The event is about the address answers are kept under, not about the column: moving a link from
 * a replaced atom to its successor writes the row and sends nothing.
 */
export function planCatalogLink(
  state: CatalogLinkState,
  next: LinkableCatalogAtom | null,
): Result<CatalogLinkChange, GrammarRuleDomainError> {
  const { current } = state;
  if ((current?.id ?? null) === (next?.id ?? null)) {
    return Result.ok({ write: false, event: null });
  }
  if (next === null) return Result.ok({ write: true, event: { to: null, reason: 'unlinked' } });

  if (state.track !== AtomTrack.GRAMMAR) {
    return Result.fail(GrammarRuleDomainError.ATOM_TRACK_NOT_LINKABLE);
  }
  if (!catalogAtomFitsLanguage(next.id, state.ruleLanguage)) {
    return Result.fail(GrammarRuleDomainError.CATALOG_ATOM_OF_ANOTHER_LANGUAGE);
  }
  if (next.replacedById !== null) {
    return Result.fail(GrammarRuleDomainError.CATALOG_ATOM_REPLACED);
  }

  if (current === null) {
    return Result.ok({ write: true, event: { to: next.id, reason: 'linked' } });
  }
  const sameAddress = (current.replacedById ?? current.id) === next.id;
  return Result.ok({
    write: true,
    event: sameAddress ? null : { to: next.id, reason: 'relinked' },
  });
}
