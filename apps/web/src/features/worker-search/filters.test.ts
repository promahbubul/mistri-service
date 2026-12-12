import { describe, expect, it } from 'vitest';

import { filtersFromSearch, searchFromFilters } from './filters';

describe('worker filters in the URL', () => {
  it('reads every filter', () => {
    expect(filtersFromSearch(new URLSearchParams('skill=3&area=5&online=1&sort=jobs'))).toEqual({
      skill: 3,
      area: 5,
      onlineOnly: true,
      sort: 'jobs',
    });
  });

  it('ignores bad values instead of failing', () => {
    expect(
      filtersFromSearch(new URLSearchParams('skill=abc&area=-2&online=yes&sort=price')),
    ).toEqual({
      skill: undefined,
      area: undefined,
      onlineOnly: false,
      sort: 'rating',
    });
  });

  it('writes only what differs from the defaults, and round-trips', () => {
    expect(searchFromFilters({ onlineOnly: false, sort: 'rating' })).toBe('');
    const filters = { skill: 2, area: 7, onlineOnly: true, sort: 'experience' as const };
    const search = searchFromFilters(filters);
    expect(search).toBe('?skill=2&area=7&online=1&sort=experience');
    expect(filtersFromSearch(new URLSearchParams(search))).toEqual(filters);
  });
});
