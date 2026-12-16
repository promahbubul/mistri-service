import { SKILL_GROUPS, WORKER_SORTS, type SkillGroup, type WorkerSort } from '@/contracts';

/** What the list can filter by (GET /workers). The API has no price or rating filter. */
export interface WorkerFilters {
  skill?: number;
  /** ENGINEER: every engineer, whatever the skill (decision 0008). */
  group?: SkillGroup;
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

/**
 * Filters live in the URL (?skill=3&group=ENGINEER&area=5&online=1&sort=jobs) so a search can be
 * shared.
 */
export function filtersFromSearch(search: URLSearchParams): WorkerFilters {
  const sort = search.get('sort');
  const group = search.get('group');
  return {
    skill: toId(search.get('skill')),
    group: SKILL_GROUPS.find((g) => g === group),
    area: toId(search.get('area')),
    onlineOnly: search.get('online') === '1',
    sort: WORKER_SORTS.find((s) => s === sort) ?? 'rating',
  };
}

export function searchFromFilters(filters: WorkerFilters): string {
  const search = new URLSearchParams();
  if (filters.skill) search.set('skill', String(filters.skill));
  if (filters.group) search.set('group', filters.group);
  if (filters.area) search.set('area', String(filters.area));
  if (filters.onlineOnly) search.set('online', '1');
  if (filters.sort !== 'rating') search.set('sort', filters.sort);
  const text = search.toString();
  return text ? `?${text}` : '';
}
