/** What the product list can filter by (GET /products). */
export interface ProductFilters {
  skill?: number;
  q?: string;
  inStockOnly: boolean;
}

/** The API refuses a longer search. */
export const SEARCH_MAX_LENGTH = 100;

export const NO_FILTERS: ProductFilters = { inStockOnly: false };

export const hasFilters = ({ skill, q, inStockOnly }: ProductFilters) =>
  skill !== undefined || q !== undefined || inStockOnly;
