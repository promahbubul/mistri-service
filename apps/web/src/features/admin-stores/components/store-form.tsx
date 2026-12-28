'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { CreateStoreData, Store } from '@/contracts';
import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { applyApiError } from '@/features/auth/errors';

import { useCreateStore, useUpdateStore } from '../hooks';
import {
  changedStore,
  NEW_STORE,
  storeFormSchema,
  toStoreFormValues,
  type StoreFormValues,
} from '../schemas';

type TextName = Exclude<keyof StoreFormValues, 'isActive'>;
const TEXT_FIELDS: readonly TextName[] = ['nameBn', 'ownerName', 'phone', 'address', 'note'];

/** A new store, or every field of one that exists. Our own store cannot be switched off. */
export function StoreForm({ store, onClose }: { store?: Store; onClose: () => void }) {
  const prefix = useId();
  // As it was when the form opened: the list may be read again meanwhile.
  const [saved] = useState(store);
  const [formError, setFormError] = useState<string | null>(null);
  const create = useCreateStore();
  const update = useUpdateStore();
  const pending = create.isPending || update.isPending;
  const form = useForm<StoreFormValues, unknown, CreateStoreData>({
    resolver: zodResolver(storeFormSchema),
    defaultValues: saved ? toStoreFormValues(saved) : NEW_STORE,
    mode: 'onTouched',
  });
  const { errors } = form.formState;

  const options = {
    onSuccess: ({ nameBn }: Store) => {
      toast.success(`${nameBn} ${saved ? 'সংরক্ষণ' : 'যোগ'} হয়েছে`);
      onClose();
    },
    onError: (error: unknown) => setFormError(applyApiError(error, TEXT_FIELDS, form.setError)),
  };

  const submit = form.handleSubmit((data) => {
    setFormError(null);
    if (!saved) {
      create.mutate(data, options);
      return;
    }
    const change = changedStore(saved, data);
    if (change) update.mutate({ id: saved.id, body: change }, options);
    else setFormError('কিছু বদলানো হয়নি।');
  });

  const textField = (
    name: TextName,
    label: string,
    input: { placeholder?: string; inputMode?: 'tel'; autoComplete?: string } = {},
  ) => {
    const id = `${prefix}-${name}`;
    const error = errors[name]?.message;
    return (
      <FormField id={id} label={label} error={error}>
        <Input
          id={id}
          autoComplete="off"
          className="h-11"
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy(id, error)}
          {...input}
          {...form.register(name)}
        />
      </FormField>
    );
  };

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
      {textField('nameBn', 'দোকানের নাম', { placeholder: 'যেমন: রহিম হার্ডওয়্যার' })}
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {textField('ownerName', 'মালিকের নাম (ইচ্ছা হলে)')}
        {textField('phone', 'ফোন (ইচ্ছা হলে)', { inputMode: 'tel', placeholder: '01XXXXXXXXX' })}
      </div>
      {textField('address', 'ঠিকানা (ইচ্ছা হলে)', { placeholder: 'যেমন: ফুলবাড়িয়া বাজার' })}
      {textField('note', 'নোট (ইচ্ছা হলে)')}

      {saved?.isOwn ? null : (
        <Controller
          control={form.control}
          name="isActive"
          render={({ field }) => (
            <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 font-medium">
              <Switch checked={field.value !== false} onCheckedChange={field.onChange} />
              {field.value !== false ? 'চালু, পণ্যে বাছা যাবে' : 'বন্ধ, নতুন পণ্যে বাছা যাবে না'}
            </label>
          )}
        />
      )}

      <FormError message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11 px-5" disabled={pending}>
          {pending ? 'জমা হচ্ছে…' : saved ? 'সংরক্ষণ করুন' : 'দোকান যোগ করুন'}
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
