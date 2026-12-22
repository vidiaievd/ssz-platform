import type { GrammarAtomAddressChange, GrammarAtomAliases } from '@ssz/contracts';

export const ATOM_ADDRESS_BOOK = Symbol('IAtomAddressBook');

export interface AddressChangeResult {
  /** Cards now under the new id. */
  moved: number;
  /** Learners who had a card on both ids: one stayed, the other is hidden. */
  merged: number;
  /** Cards an unlink brought back. */
  restored: number;
}

/** Where old grammar atom ids lead, and the move of memory when that changes (plan 101, Р5). */
export interface IAtomAddressBook {
  /** The aliases among `ids`; an id without one is absent. */
  aliasesOf(ids: readonly string[]): Promise<GrammarAtomAliases>;
  /**
   * Stores the alias and moves cards and flags in one transaction with the event's mark; null when
   * the event was applied before.
   */
  apply(
    event: { eventId: string; eventType: string },
    change: GrammarAtomAddressChange,
  ): Promise<AddressChangeResult | null>;
}
