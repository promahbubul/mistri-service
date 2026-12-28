'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  PRODUCT_SKILLS_MAX,
  PRODUCT_UNIT_LABELS,
  PRODUCT_UNITS,
  type AdminProduct,
  type Store,
} from '@/contracts';
import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useStores } from '@/features/admin-stores/hooks';
import { useMe } from '@/features/auth/hooks';
import { Chip } from '@/features/bookings/components/chip';
import { useSkills } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';

import { useCreateProduct, useUpdateProduct } from '../hooks';
import {
  changedProduct,
  formField,
  NEW_PRODUCT,
  productFormSchema,
  toFormValues,
  toProductBody,
  type ProductFormData,
  type ProductFormValues,
} from '../schemas';

import { ImagesField } from './images-field';

/** A new product, or every field of one that exists. Waits for the stores to choose from. */
export function ProductForm({ product, onClose }: { product?: AdminProduct; onClose: () => void }) {
  const stores = useStores();
  const me = useMe();
  if (stores.isPending || me.isPending) {
    return (
      <div aria-busy className="h-96 animate-pulse rounded-xl bg-muted">
        <span className="sr-only">দোকানের তালিকা আনা হচ্ছে…</span>
      </div>
    );
  }
  if (stores.isError) {
    return (
      <ErrorState
        message={toApiError(stores.error).message}
        onRetry={() => void stores.refetch()}
        retrying={stores.isRefetching}
      />
    );
  }
  return (
    <ProductFields
      product={product}
      onClose={onClose}
      stores={stores.data}
      isAdmin={me.data?.role === 'ADMIN'}
    />
  );
}

function ProductFields({
  product,
  onClose,
  stores,
  isAdmin,
}: {
  product?: AdminProduct;
  onClose: () => void;
  stores: readonly Store[];
  /** Only an admin sees and sets the cost price. */
  isAdmin: boolean;
}) {
  const prefix = useId();
  // As it was when the form opened: the list may be read again meanwhile.
  const [saved] = useState(product);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const skills = useSkills();
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const pending = create.isPending || update.isPending;
  const form = useForm<ProductFormValues, unknown, ProductFormData>({
    resolver: zodResolver(productFormSchema),
    defaultValues: saved
      ? toFormValues(saved)
      : { ...NEW_PRODUCT, storeId: String(stores.find((store) => store.isOwn)?.id ?? '') },
    mode: 'onTouched',
  });
  const { control, register, formState } = form;
  const { errors } = formState;

  const options = {
    onSuccess: ({ nameBn }: AdminProduct) => {
      toast.success(`${nameBn} ${saved ? 'সংরক্ষণ' : 'যোগ'} হয়েছে`);
      onClose();
    },
    onError: (error: unknown) => {
      const apiError = toApiError(error);
      let placed = false;
      for (const [path, message] of Object.entries(apiError.fieldErrors())) {
        const field = formField(path);
        if (!field) continue;
        form.setError(field, { type: 'server', message });
        placed = true;
      }
      if (!placed) setFormError(apiError.message);
    },
  };

  const submit = form.handleSubmit((data) => {
    setFormError(null);
    const body = toProductBody(data, isAdmin);
    if (!saved) {
      create.mutate(body, options);
      return;
    }
    const change = changedProduct(saved, body);
    if (change) update.mutate({ id: saved.id, body: change }, options);
    else setFormError('কিছু বদলানো হয়নি।');
  });

  const textField = (
    name: 'nameBn' | 'price' | 'costPrice' | 'stock' | 'sortOrder',
    label: string,
    {
      hint,
      ...input
    }: { hint?: string; placeholder?: string; inputMode?: 'numeric' | 'decimal' } = {},
  ) => {
    const id = `${prefix}-${name}`;
    const error = errors[name]?.message;
    return (
      <FormField id={id} label={label} error={error} hint={hint}>
        <Input
          id={id}
          autoComplete="off"
          className="h-11"
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy(id, error, hint)}
          {...input}
          {...register(name)}
        />
      </FormField>
    );
  };
  const descriptionId = `${prefix}-description`;
  const storeFieldId = `${prefix}-store`;
  // Open stores, and the product's own store even when it is switched off.
  const storeChoices = stores.filter((store) => store.isActive || store.id === saved?.store.id);

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
      {textField('nameBn', 'পণ্যের নাম', { placeholder: 'যেমন: ইলেকট্রিক তার ১.৫ মিমি' })}
      <FormField id={descriptionId} label="বিবরণ (ইচ্ছা হলে)" error={errors.description?.message}>
        <Textarea
          id={descriptionId}
          rows={3}
          aria-invalid={Boolean(errors.description)}
          aria-describedby={describedBy(descriptionId, errors.description?.message)}
          {...register('description')}
        />
      </FormField>

      <Controller
        control={control}
        name="unit"
        render={({ field }) => (
          <div className="flex flex-col gap-1.5">
            <p id={`${prefix}-unit`} className="text-sm font-medium">
              একক
            </p>
            <div role="group" aria-labelledby={`${prefix}-unit`} className="flex flex-wrap gap-2">
              {PRODUCT_UNITS.map((unit) => (
                <Chip
                  key={unit}
                  selected={field.value === unit}
                  onClick={() => field.onChange(unit)}
                >
                  {PRODUCT_UNIT_LABELS[unit]}
                </Chip>
              ))}
            </div>
          </div>
        )}
      />
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <FormField id={storeFieldId} label="কোন দোকানের পণ্য" error={errors.storeId?.message}>
          <Select
            id={storeFieldId}
            aria-invalid={Boolean(errors.storeId)}
            aria-describedby={describedBy(storeFieldId, errors.storeId?.message)}
            {...register('storeId')}
          >
            {storeChoices.map((store) => (
              <option key={store.id} value={store.id}>
                {store.nameBn}
                {store.isActive ? '' : ' (বন্ধ)'}
              </option>
            ))}
          </Select>
        </FormField>
        {isAdmin
          ? textField('costPrice', 'কেনা দাম, এক একক (টাকা, ইচ্ছা হলে)', {
              inputMode: 'decimal',
              placeholder: 'যেমন: ২৮',
              hint: 'শুধু অ্যাডমিন দেখেন। লাভের হিসাবে লাগে।',
            })
          : null}
      </div>
      <div className="grid items-start gap-4 sm:grid-cols-3">
        {textField('price', 'এক এককের দাম (টাকা)', {
          inputMode: 'decimal',
          placeholder: 'যেমন: ৩৫',
        })}
        {textField('stock', 'স্টক', { inputMode: 'numeric', placeholder: 'যেমন: ১০০' })}
        {textField('sortOrder', 'সাজানোর ক্রম', {
          inputMode: 'numeric',
          hint: 'ছোট সংখ্যা শপে আগে দেখায়।',
        })}
      </div>

      <Controller
        control={control}
        name="skillIds"
        render={({ field }) => (
          <div className="flex flex-col gap-1.5">
            <p id={`${prefix}-skills`} className="text-sm font-medium">
              কাজের বিভাগ (এক বা একাধিক)
            </p>
            {skills.isPending ? (
              <div aria-busy className="h-10 animate-pulse rounded-full bg-muted">
                <span className="sr-only">বিভাগ আনা হচ্ছে…</span>
              </div>
            ) : !skills.data ? (
              <ErrorState
                message={toApiError(skills.error).message}
                onRetry={() => void skills.refetch()}
                retrying={skills.isRefetching}
              />
            ) : (
              <div
                role="group"
                aria-labelledby={`${prefix}-skills`}
                className="flex flex-wrap gap-2"
              >
                {skills.data.map((skill) => {
                  const selected = field.value.includes(skill.id);
                  return (
                    <Chip
                      key={skill.id}
                      selected={selected}
                      disabled={!selected && field.value.length >= PRODUCT_SKILLS_MAX}
                      onClick={() => {
                        field.onChange(
                          selected
                            ? field.value.filter((id) => id !== skill.id)
                            : [...field.value, skill.id],
                        );
                        if (errors.skillIds) void form.trigger('skillIds');
                      }}
                    >
                      {skill.nameBn}
                    </Chip>
                  );
                })}
              </div>
            )}
            {errors.skillIds?.message ? (
              <p role="alert" className="text-sm text-destructive">
                {errors.skillIds.message}
              </p>
            ) : null}
          </div>
        )}
      />

      <Controller
        control={control}
        name="images"
        render={({ field, fieldState }) => {
          const change = (images: ProductFormValues['images']) => {
            field.onChange(images);
            if (fieldState.error) void form.trigger('images');
          };
          return (
            <ImagesField
              images={field.value}
              error={fieldState.error?.message}
              onAdd={(image) => change([...form.getValues('images'), image])}
              onChange={change}
              onUploading={setUploading}
            />
          );
        }}
      />

      <Controller
        control={control}
        name="isActive"
        render={({ field }) => (
          <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 font-medium">
            <Switch checked={field.value} onCheckedChange={field.onChange} />
            {field.value ? 'শপে দেখা যাবে' : 'বন্ধ, শপে দেখা যাবে না'}
          </label>
        )}
      />

      <FormError message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11 px-5" disabled={pending || uploading}>
          {pending ? 'জমা হচ্ছে…' : saved ? 'সংরক্ষণ করুন' : 'পণ্য যোগ করুন'}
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
