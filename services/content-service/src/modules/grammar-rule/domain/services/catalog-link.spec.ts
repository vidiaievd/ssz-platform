import { catalogAtomFitsLanguage, planCatalogLink } from './catalog-link.js';
import { GrammarRuleDomainError } from '../exceptions/grammar-rule-domain.exceptions.js';
import { AtomTrack } from '../value-objects/atom-track.vo.js';

// Plan 101, step 10.

const A = { id: 'nb:passive.s-form', replacedById: null };
const B = { id: 'nb:passive.bli-form', replacedById: null };
const A_REPLACED_BY_B = { id: 'nb:passive.s-form', replacedById: B.id };

const state = (
  current: { id: string; replacedById: string | null } | null = null,
  track = AtomTrack.GRAMMAR,
  ruleLanguage = 'nb',
) => ({ track, ruleLanguage, current });

describe('planCatalogLink', () => {
  it.each([
    ['linked', null, A, A.id],
    ['relinked', A, B, B.id],
    ['unlinked', A, null, null],
    ['unlinked', A_REPLACED_BY_B, null, null],
  ])('announces %s', (reason, current, next, to) => {
    expect(planCatalogLink(state(current), next).value).toEqual({
      write: true,
      event: { to, reason },
    });
  });

  it.each([
    ['the same link', A, A],
    ['the same link to an atom replaced since', A_REPLACED_BY_B, A_REPLACED_BY_B],
    ['no link on an atom without one', null, null],
  ])('does nothing for %s', (_name, current, next) => {
    expect(planCatalogLink(state(current), next).value).toEqual({ write: false, event: null });
  });

  it('follows a replacement without an event: the answers already go to the successor', () => {
    expect(planCatalogLink(state(A_REPLACED_BY_B), B).value).toEqual({ write: true, event: null });
  });

  it('refuses a lexis atom, another language and a replaced atom', () => {
    expect(planCatalogLink(state(null, AtomTrack.LEXIS), A).error).toBe(
      GrammarRuleDomainError.ATOM_TRACK_NOT_LINKABLE,
    );
    expect(planCatalogLink(state(null, AtomTrack.GRAMMAR, 'en'), A).error).toBe(
      GrammarRuleDomainError.CATALOG_ATOM_OF_ANOTHER_LANGUAGE,
    );
    expect(planCatalogLink(state(), A_REPLACED_BY_B).error).toBe(
      GrammarRuleDomainError.CATALOG_ATOM_REPLACED,
    );
  });
});

describe('catalogAtomFitsLanguage', () => {
  it('compares the primary subtag', () => {
    expect(catalogAtomFitsLanguage(A.id, 'nb')).toBe(true);
    expect(catalogAtomFitsLanguage(A.id, 'nb-NO')).toBe(true);
    expect(catalogAtomFitsLanguage(A.id, 'nn')).toBe(false);
  });
});
