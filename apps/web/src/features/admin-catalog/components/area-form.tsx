'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  AREA_PARENT_TYPES,
  AREA_TYPE_LABELS,
  AREA_TYPES,
  type AdminArea,
  type UpdateAreaBody,
} from '@mistri/shared';
import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { applyApiError } from '@/features/auth/errors';
import { Chip } from '@/features/bookings/components/chip';

import { parentChoices } from '../areas';
import { useCreateArea, useUpdateArea } from '../hooks';
import { areaFormSchema, type AreaFormData, type AreaFormValues } from '../schemas';

/** A new area, or the names of one that exists: its type and place are fixed. */
export function AreaForm({
  area,
  areas,
  onClose,
}: {
  area?: AdminArea;
  areas: readonly AdminArea[];
  onClose: () => void;
}) {
  const prefix = useId();
  const [saved] = useState(area);
  const [formError, setFormError] = useState<string | null>(null);
  const create = useCreateArea();
  const update = useUpdateArea();
  const pending = create.isPending || update.isPending;
  const form = useForm<AreaFormValues, unknown, AreaFormData>({
    resolver: zodResolver(areaFormSchema),
    defaultValues: {
      type: saved?.type ?? 'WARD',
      parentId: saved?.parentId ? String(saved.parentId) : '',
      nameBn: saved?.nameBn ?? '',
      nameEn: saved?.nameEn ?? '',
    },
    mode: 'onTouched',
  });
  const { errors } = form.formState;
  const type = useWatch({ control: form.control, name: 'type' });
  const parents = parentChoices(areas, type);

  const options = {
    onSuccess: ({ nameBn }: AdminArea) => {
      toast.success(`${nameBn} ${saved ? 'সংরক্ষণ' : 'যোগ'} হয়েছে`);
      onClose();
    },
    onError: (error: unknown) =>
      setFormError(applyApiError(error, ['nameBn', 'nameEn', 'parentId', 'type'], form.setError)),
  };
  const submit = form.handleSubmit((data) => {
    setFormError(null);
    if (!saved) {
      create.mutate(data, options);
      return;
    }
    const body: UpdateAreaBody = {
      ...(data.nameBn !== saved.nameBn && { nameBn: data.nameBn }),
      ...(data.nameEn !== saved.nameEn && { nameEn: data.nameEn }),
    };
    if (Object.keys(body).length > 0) update.mutate({ id: saved.id, body }, options);
    else setFormError('কিছু বদলানো হয়নি।');
  });

  const nameField = (name: 'nameBn' | 'nameEn', label: string, placeholder: string) => {
    const id = `${prefix}-${name}`;
    const error = errors[name]?.message;
    return (
      <FormField id={id} label={label} error={error}>
        <Input
          id={id}
          autoComplete="off"
          className="h-11"
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy(id, error)}
          {...form.register(name)}
        />
      </FormField>
    );
  };
  const parentId = `${prefix}-parent`;
  const parentError = errors.parentId?.message;

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
      <h2 className="text-lg font-semibold">{saved ? 'এলাকার নাম বদলান' : 'নতুন এলাকা'}</h2>
      {saved ? null : (
        <div className="flex flex-col gap-1.5">
          <p id={`${prefix}-type`} className="text-sm font-medium">
            ধরন
          </p>
          <div role="group" aria-labelledby={`${prefix}-type`} className="flex flex-wrap gap-2">
            {AREA_TYPES.map((value) => (
              <Chip
                key={value}
                selected={type === value}
                onClick={() => {
                  form.setValue('type', value);
                  // The chosen one may not be allowed around the new type.
                  form.setValue('parentId', '');
                  form.clearErrors('parentId');
                }}
              >
                {AREA_TYPE_LABELS[value]}
              </Chip>
            ))}
          </div>
        </div>
      )}
      {!saved && AREA_PARENT_TYPES[type].length > 0 ? (
        <FormField
          id={parentId}
          label="কোন এলাকার ভেতরে"
          error={parentError}
          hint="ধরন আর এটা পরে বদলানো যায় না।"
        >
          <select
            id={parentId}
            className="h-11 w-full rounded-lg border border-input bg-card px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
            aria-invalid={Boolean(parentError)}
            aria-describedby={describedBy(parentId, parentError, 'hint')}
            {...form.register('parentId')}
          >
            <option value="">এলাকা বাছুন</option>
            {parents.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </FormField>
      ) : null}
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {nameField('nameBn', 'বাংলা নাম', 'যেমন: ওয়ার্ড ৩')}
        {nameField('nameEn', 'ইংরেজি নাম (ইচ্ছা হলে)', 'যেমন: Ward 3')}
      </div>
      <FormError message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11 px-5" disabled={pending}>
          {pending ? 'জমা হচ্ছে…' : saved ? 'সংরক্ষণ করুন' : 'এলাকা যোগ করুন'}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-5"
          disabled={pending}
          onClick={onClose}
        >
          বাতিল
        </Button>
      </div>
    </form>
  );
}
