/**
 * A grammar atom of the platform catalogue (plan 101, Р1): `<language>:<topic>.<atom>`, such as
 * `nb:passive.s-form`. The dot is required, so a key never reads as a sound (`nb:kj`). The level
 * is not part of the key: it may change, the key never does.
 */
export const CATALOG_ATOM_KEY = /^[a-z]{2,3}:[a-z0-9-]+\.[a-z0-9-]+$/;

/** The engine accepts no longer an atom id in a teacher's mark (`review-attempt.dto.ts`). */
export const CATALOG_ATOM_KEY_MAX_LENGTH = 64;

/**
 * Whether an id of a `grammar_rule_atom` is a catalogue key rather than the uuid of a course's own
 * atom. Both travel in the same field (Р10), and only a uuid may reach a uuid column.
 */
export function isCatalogAtomKey(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= CATALOG_ATOM_KEY_MAX_LENGTH &&
    CATALOG_ATOM_KEY.test(value)
  );
}
