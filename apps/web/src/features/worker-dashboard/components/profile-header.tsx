'use client';

import { WORKER_STATUS_LABELS, type MyWorkerProfile } from '@mistri/shared';
import { BadgeCheck } from 'lucide-react';

import { Avatar } from '@/components/ui/avatar';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { AvailabilityBadge } from '@/features/worker-search/components/availability-badge';
import { toApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import { useSetAvailability } from '../hooks';

/** Photo, name, Mistri ID, verified and online badges, and the online switch once approved. */
export function ProfileHeader({ profile }: { profile: MyWorkerProfile }) {
  const setAvailability = useSetAvailability();
  const approved = profile.status === 'APPROVED';
  const online = profile.availability === 'ONLINE';

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <Avatar src={profile.avatarUrl} name={profile.name} className="size-16" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="text-lg font-semibold break-words">{profile.name}</p>
            {profile.workerCode ? (
              <p className="text-muted-foreground">মিস্ত্রী আইডি: {profile.workerCode}</p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  'inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-semibold',
                  approved
                    ? 'bg-primary/10 text-primary'
                    : profile.status === 'PENDING_VERIFICATION'
                      ? 'bg-action/15 text-foreground'
                      : 'bg-destructive/10 text-destructive',
                )}
              >
                {approved ? <BadgeCheck className="size-3.5" aria-hidden /> : null}
                {WORKER_STATUS_LABELS[profile.status]}
              </span>
              {approved ? <AvailabilityBadge availability={profile.availability} /> : null}
            </div>
          </div>
        </div>
        {approved ? (
          <div className="flex items-center gap-4 border-t pt-4">
            <label htmlFor="availability" className="flex-1">
              <span className="block font-medium">নতুন কাজ নিতে প্রস্তুত</span>
              <span className="block text-muted-foreground">
                {online ? 'অনলাইন: অ্যাডমিন আপনাকে কাজ দিতে পারবেন' : 'অফলাইন: এখন নতুন কাজ আসবে না'}
              </span>
            </label>
            <Switch
              id="availability"
              checked={online}
              disabled={setAvailability.isPending}
              onCheckedChange={(checked) => setAvailability.mutate(checked ? 'ONLINE' : 'OFFLINE')}
            />
          </div>
        ) : null}
        {setAvailability.isError ? (
          <p role="alert" className="text-destructive">
            {toApiError(setAvailability.error).message}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
