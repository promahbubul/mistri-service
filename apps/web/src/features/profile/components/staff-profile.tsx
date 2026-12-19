'use client';

import { ROLE_LABELS } from '@/contracts';
import { KeyRound } from 'lucide-react';
import Link from 'next/link';

import { ErrorState } from '@/components/feedback/error-state';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useMe } from '@/features/auth/hooks';
import { toApiError } from '@/lib/api-error';

import { ProfileCard } from './profile-card';

/** A staff member's own name, photo and password, inside the admin panel. */
export function StaffProfile() {
  const me = useMe();
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      {me.data ? (
        <ProfileCard user={me.data} />
      ) : me.isError ? (
        <ErrorState
          message={toApiError(me.error).message}
          onRetry={() => void me.refetch()}
          retrying={me.isRefetching}
        />
      ) : (
        <div aria-busy className="h-60 animate-pulse rounded-xl bg-muted">
          <span className="sr-only">আপনার তথ্য আনা হচ্ছে…</span>
        </div>
      )}
      <Button asChild variant="outline" className="h-11 w-fit px-5">
        <Link href="/change-password">
          <KeyRound aria-hidden />
          পাসওয়ার্ড বদলান
        </Link>
      </Button>
    </div>
  );
}

/** Who is signed in, at the foot of the admin menu; opens their profile. */
export function StaffProfileLink() {
  const me = useMe().data;
  return (
    <Link
      href="/admin/profile"
      className="mb-1 flex min-h-11 items-center gap-3 rounded-md px-3 py-1.5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Avatar
        src={me?.avatarUrl ?? null}
        name={me?.name ?? ''}
        className="size-8 rounded-full text-sm"
      />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-medium">{me?.name ?? 'আমার প্রোফাইল'}</span>
        {me ? (
          <span className="text-xs text-muted-foreground">{ROLE_LABELS[me.role]} · প্রোফাইল</span>
        ) : null}
      </span>
    </Link>
  );
}
