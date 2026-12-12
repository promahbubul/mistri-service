import { toBanglaDigits, type WorkerProfile } from '@mistri/shared';
import type { Metadata } from 'next';

import type { Lookup } from '@/server/public-api';

import { experienceText, jobsText, ratingText } from './format';

const names = (items: { nameBn: string }[], max: number) =>
  items
    .slice(0, max)
    .map((item) => item.nameBn)
    .join(', ');

function describe(worker: WorkerProfile): string {
  const areas = names(worker.areas, 3);
  return [
    `${worker.name}${worker.skills.length ? `: ${names(worker.skills, 4)}` : ''}`,
    areas && `এলাকা: ${areas}`,
    worker.ratingCount > 0 &&
      `রেটিং ${ratingText(worker.avgRating, worker.ratingCount)} (${toBanglaDigits(worker.ratingCount)} জনের)`,
    worker.totalJobs > 0 && jobsText(worker.totalJobs),
    experienceText(worker.experienceYears),
    'মিস্ত্রী ২৪/৭-এ বুক করুন',
  ]
    .filter(Boolean)
    .join('। ')
    .concat('।');
}

/** Title and description of a worker's profile page, general ones when the API did not answer. */
export function workerMetadata(lookup: Lookup<WorkerProfile>): Metadata {
  if (lookup.status !== 'found') {
    return {
      title: 'মিস্ত্রীর প্রোফাইল',
      ...(lookup.status === 'missing' && { robots: { index: false } }),
    };
  }
  const worker = lookup.item;
  const skills = names(worker.skills, 2);
  return {
    title: skills ? `${worker.name}, ${skills}` : worker.name,
    description: describe(worker),
  };
}
