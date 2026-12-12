import { WORKER_SORTS, type WorkerSort } from '@mistri/shared';

/** What the list can filter by (GET /workers). The API has no price or rating filter. */
export interface WorkerFilters {
  skill?: number;
  area?: number;
  onlineOnly: boolean;
  sort: WorkerSort;
}

export const SORT_LABELS: Record<WorkerSort, string> = {
  rating: 'সেরা রেটিং',
  jobs: 'বেশি কাজ',
  experience: 'বেশি অভিজ্ঞ',
};

const toId = (value: string | null) => {
  const id = Number(value);
  return value !== null && Number.isInteger(id) && id > 0 ? id : undefined;
};

/** Filters live in the URL (?skill=3&area=5&online=1&sort=jobs) so a search can be shared. */
export function filtersFromSearch(search: URLSearchParams): WorkerFilters {
  const sort = search.get('sort');
  return {
    skill: toId(search.get('skill')),
    area: toId(search.get('area')),
    onlineOnly: search.get('online') === '1',
    sort: WORKER_SORTS.find((s) => s === sort) ?? 'rating',
  };
}

export function searchFromFilters(filters: WorkerFilters): string {
  const search = new URLSearchParams();
  if (filters.skill) search.set('skill', String(filters.skill));
  if (filters.area) search.set('area', String(filters.area));
  if (filters.onlineOnly) search.set('online', '1');
  if (filters.sort !== 'rating') search.set('sort', filters.sort);
  const text = search.toString();
  return text ? `?${text}` : '';
}
