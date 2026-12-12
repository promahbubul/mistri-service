/** What the product list can filter by (GET /products). */
export interface ProductFilters {
  skill?: number;
  q?: string;
  inStockOnly: boolean;
}

/** The API refuses a longer search. */
export const SEARCH_MAX_LENGTH = 100;

export const NO_FILTERS: ProductFilters = { inStockOnly: false };

/** Filters live in the URL (?skill=3&q=তার&stock=1) so a search can be shared. */
export function filtersFromSearch(search: URLSearchParams): ProductFilters {
  const skill = Number(search.get('skill'));
  return {
    skill: Number.isInteger(skill) && skill > 0 ? skill : undefined,
    q: search.get('q')?.trim().slice(0, SEARCH_MAX_LENGTH) || undefined,
    inStockOnly: search.get('stock') === '1',
  };
}

export function searchFromFilters(filters: ProductFilters): string {
  const search = new URLSearchParams();
  if (filters.skill) search.set('skill', String(filters.skill));
  if (filters.q) search.set('q', filters.q);
  if (filters.inStockOnly) search.set('stock', '1');
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const hasFilters = (filters: ProductFilters) => searchFromFilters(filters) !== '';

/** The shop showing one work category. */
export const skillHref = (skill: number) => `/shop${searchFromFilters({ ...NO_FILTERS, skill })}`;
