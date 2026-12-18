'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { AdminWorker } from '@/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { DetailsStep } from '@/features/worker-apply/components/details-step';
import { WorkStep } from '@/features/worker-apply/components/work-step';
import {
  formFieldOfApiPath,
  profileFormFromProfile,
  profileFormSchema,
  toUpdateBody,
  type ProfileForm,
  type ProfileFormData,
  type ProfileFormValues,
} from '@/features/worker-apply/schemas';
import { toApiError } from '@/lib/api-error';

import { useUpdateAdminWorker } from '../hooks';

const nameSchema = z
  .string()
  .trim()
  .min(2, 'নাম কমপক্ষে ২ অক্ষরের হতে হবে')
  .max(100, 'নাম ১০০ অক্ষরের বেশি হতে পারবে না');

const NAME_FIELD = 'name';
const PROFILE_FIELDS = new Set<string>(Object.keys(profileFormSchema.shape));

/**
 * The staff edit a worker with the worker's own profile fields, plus the name. The NID and the
 * certificate only change when the worker applies again.
 */
export function WorkerEditForm({ worker, onDone }: { worker: AdminWorker; onDone: () => void }) {
  const update = useUpdateAdminWorker();
  const [name, setName] = useState(worker.name);
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const form: ProfileForm = useForm<ProfileFormValues, unknown, ProfileFormData>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: profileFormFromProfile(worker),
    mode: 'onTouched',
  });

  const onValid = (data: ProfileFormData) => {
    const parsedName = nameSchema.safeParse(name);
    if (!parsedName.success) {
      setNameError(parsedName.error.issues[0]?.message ?? 'সঠিক নাম দিন');
      return;
    }
    setFormError(null);
    update.mutate(
      { id: worker.id, body: { name: parsedName.data, ...toUpdateBody(data) } },
      {
        onSuccess: () => {
          toast.success('মিস্ত্রীর তথ্য সংরক্ষণ হয়েছে');
          onDone();
        },
        onError: (error) => {
          const apiError = toApiError(error);
          let placed = false;
          for (const [path, message] of Object.entries(apiError.fieldErrors())) {
            const field = formFieldOfApiPath(path);
            if (path === NAME_FIELD) {
              setNameError(message);
              placed = true;
            } else if (field && PROFILE_FIELDS.has(field)) {
              form.setError(field as keyof ProfileFormValues, { type: 'server', message });
              placed = true;
            }
          }
          if (!placed) setFormError(apiError.message);
        },
      },
    );
  };

  return (
    <Card>
      <CardContent>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit(onValid)();
          }}
        >
          <h2 className="text-lg font-semibold">তথ্য বদলান</h2>
          <FormError message={formError} />
          <FormField id="worker-name" label="নাম" error={nameError ?? undefined}>
            <Input
              id="worker-name"
              autoComplete="off"
              className="h-11"
              value={name}
              maxLength={100}
              aria-invalid={Boolean(nameError)}
              aria-describedby={describedBy('worker-name', nameError ?? undefined)}
              onChange={(event) => {
                setName(event.target.value);
                setNameError(null);
              }}
            />
          </FormField>
          <WorkStep form={form} canAddEngineer={Boolean(worker.engineer)} />
          <DetailsStep form={form} />
          <p className="text-sm text-muted-foreground">
            NID আর সার্টিফিকেট এখানে বদলানো যায় না, মিস্ত্রীকে আবার আবেদন করতে হয়।
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="lg" className="h-11" onClick={onDone}>
              বাতিল
            </Button>
            <Button type="submit" size="lg" className="h-11" disabled={update.isPending}>
              {update.isPending ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
