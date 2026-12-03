/** A language with at least one course anybody may enrol in, and how many such courses it has. */
export interface CatalogLanguage {
  code: string;
  courses: number;
}

export interface ICatalogLanguagesReader {
  /** Languages of public, published, live courses — most courses first, then by code. */
  read(): Promise<CatalogLanguage[]>;
}

export const CATALOG_LANGUAGES_READER = Symbol('CATALOG_LANGUAGES_READER');
