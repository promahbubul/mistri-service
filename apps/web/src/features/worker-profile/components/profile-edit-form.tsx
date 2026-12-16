'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { MyWorkerProfile } from '@/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { Button } from '@/components/ui/button';
import { DetailsStep } from '@/features/worker-apply/components/details-step';
import { WorkStep } from '@/features/worker-apply/components/work-step';
import { useMyWorkerProfile } from '@/features/worker-apply/hooks';
import {
  formFieldOfApiPath,
  profileFormFromProfile,
  profileFormSchema,
  toUpdateBody,
  type ProfileFormData,
  type ProfileFormValues,
} from '@/features/worker-apply/schemas';
import { toApiError } from '@/lib/api-error';

import { useUpdateWorkerProfile } from '../hooks';

const PROFILE_FIELDS = new Set<string>(Object.keys(profileFormSchema.shape));

function EditForm({ worker }: { worker: MyWorkerProfile }) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const update = useUpdateWorkerProfile();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ProfileFormValues, unknown, ProfileFormData>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: profileFormFromProfile(worker),
    mode: 'onTouched',
  });

  const onValid = (data: ProfileFormData) => {
    setFormError(null);
    update.mutate(toUpdateBody(data), {
      onSuccess: () => {
        toast.success('তথ্য সংরক্ষণ হয়েছে');
        startNavigation(() => router.push('/my-work'));
      },
      onError: (error) => {
        const apiError = toApiError(error);
        let placed = false;
        for (const [path, message] of Object.entries(apiError.fieldErrors())) {
          const field = formFieldOfApiPath(path);
          if (field && PROFILE_FIELDS.has(field)) {
            form.setError(field as keyof ProfileFormValues, { type: 'server', message });
            placed = true;
          }
        }
        if (!placed) setFormError(apiError.message);
      },
    });
  };

  const busy = update.isPending || navigating;
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit(onValid)();
      }}
    >
      <FormError message={formError} />
      <WorkStep form={form} canAddEngineer={Boolean(worker.engineer)} />
      <DetailsStep form={form} />
      <div className="flex gap-2">
        <Button asChild variant="outline" size="lg" className="h-11">
          <Link href="/my-work">বাতিল</Link>
        </Button>
        <Button type="submit" size="lg" className="h-11" disabled={busy}>
          {busy ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
        </Button>
      </div>
    </form>
  );
}

/** Change skills, areas, price and text. No new review is needed; the NID cannot change here. */
export function ProfileEditForm() {
  const profile = useMyWorkerProfile(true);
  if (profile.isPending)
    return <div aria-busy className="h-72 animate-pulse rounded-xl bg-muted" />;
  if (profile.isError) {
    return (
      <ErrorState
        message={toApiError(profile.error).message}
        onRetry={() => void profile.refetch()}
        retrying={profile.isRefetching}
      />
    );
  }
  return <EditForm worker={profile.data} />;
}
