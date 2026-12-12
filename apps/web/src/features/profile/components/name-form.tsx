'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { applyApiError } from '@/features/auth/errors';

import { useUpdateName } from '../hooks';
import { nameFormSchema, type NameFormValues } from '../schemas';

export function NameForm({ name, onClose }: { name: string; onClose: () => void }) {
  const update = useUpdateName();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<NameFormValues>({
    resolver: zodResolver(nameFormSchema),
    defaultValues: { name },
  });

  const submit = handleSubmit((values) => {
    setFormError(null);
    if (values.name === name) return onClose();
    update.mutate(values, {
      onSuccess: () => {
        toast.success('নাম বদলানো হয়েছে');
        onClose();
      },
      onError: (error) => setFormError(applyApiError(error, ['name'], setError)),
    });
  });

  const error = errors.name?.message;
  return (
    <form noValidate className="flex flex-col gap-3" onSubmit={(event) => void submit(event)}>
      <FormField id="name" label="আপনার নাম" error={error}>
        <Input
          id="name"
          autoComplete="name"
          autoFocus
          className="h-11"
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy('name', error)}
          {...register('name')}
        />
      </FormField>
      <FormError message={formError} />
      <div className="flex gap-2">
        <Button type="submit" className="h-11 px-5" disabled={update.isPending}>
          {update.isPending ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-5"
          disabled={update.isPending}
          onClick={onClose}
        >
          বাদ দিন
        </Button>
      </div>
    </form>
  );
}
