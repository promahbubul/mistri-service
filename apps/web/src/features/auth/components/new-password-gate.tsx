'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { useMe } from '../hooks';

/**
 * Signed in with a temporary password, the api refuses every page but the new-password one. Login
 * sends people there; this does the same when they left it and opened another page.
 */
export function NewPasswordGate() {
  const router = useRouter();
  const mustChange = useMe().data?.mustChangePassword ?? false;

  useEffect(() => {
    if (mustChange) router.replace('/change-password');
  }, [mustChange, router]);

  return null;
}
