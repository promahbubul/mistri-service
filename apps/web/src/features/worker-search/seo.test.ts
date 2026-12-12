import { describe, expect, it } from 'vitest';

import { MOCK_WORKERS } from '@/mocks/catalog-data';

import { workerMetadata } from './seo';

const worker = MOCK_WORKERS[0]!;

describe('workerMetadata', () => {
  it('names the worker, the skills, the areas and the rating', () => {
    const { title, description } = workerMetadata({ status: 'found', item: worker });
    expect(title).toBe('মোঃ আব্দুল করিম, ইলেকট্রিশিয়ান, এসি ও ফ্রিজ');
    expect(description).toContain('এলাকা: ফুলবাড়িয়া পৌরসভা, ফুলবাড়িয়া বাজার');
    expect(description).toContain('রেটিং ৪.৮ (৩৭ জনের)');
  });

  it('says nothing about ratings and jobs a new worker does not have', () => {
    const { description } = workerMetadata({
      status: 'found',
      item: { ...worker, ratingCount: 0, avgRating: 0, totalJobs: 0 },
    });
    expect(description).not.toContain('রেটিং');
    expect(description).not.toContain('টি কাজ');
  });

  it('falls back to a general title, and hides only a missing worker from search engines', () => {
    expect(workerMetadata({ status: 'unavailable' })).toEqual({ title: 'মিস্ত্রীর প্রোফাইল' });
    expect(workerMetadata({ status: 'missing' }).robots).toEqual({ index: false });
  });
});
