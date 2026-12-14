'use client';

import { BriefcaseBusiness, History } from 'lucide-react';

import { BookingList } from './booking-list';

/** Jobs the admin gave this worker; the same list and detail pages as the customer's. */
export function WorkerJobs() {
  return (
    <BookingList
      empty={{
        active: {
          icon: BriefcaseBusiness,
          illustration: 'jobs',
          title: 'এখন কোনো কাজ নেই',
          description: 'অ্যাডমিন আপনাকে কাজ দিলে এখানে দেখতে পাবেন। অনলাইন থাকলে বেশি কাজ পাবেন।',
        },
        past: {
          icon: History,
          illustration: 'jobs',
          title: 'আগের কোনো কাজ নেই',
          description: 'শেষ হওয়া বা বাতিল হওয়া কাজ এখানে থাকবে।',
        },
      }}
    />
  );
}
