'use client';

import { useParams } from 'next/navigation';

import { WorkerProfile } from './worker-profile';

/** Reads the id from the URL in the browser, so the page itself stays static. */
export function WorkerProfilePage() {
  const { id } = useParams<{ id: string }>();
  return <WorkerProfile id={id} />;
}
