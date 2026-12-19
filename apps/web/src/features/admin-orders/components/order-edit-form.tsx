'use client';

import {
  ORDER_ADDRESS_MAX_LENGTH,
  ORDER_NOTE_MAX_LENGTH,
  adminUpdateOrderBodySchema,
  calculateOrderTotals,
  editableOrderFields,
  formatTaka,
  type AdminOrderDetail,
} from '@/contracts';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { areaRows } from '@/features/worker-search/area-rows';
import { useAreas } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';

import { draftOfOrder, toAdminUpdateOrderBody, type OrderDraft } from '../draft';
import { isOrderConflict, useAdminUpdateOrder } from '../hooks';

type Errors = Partial<Record<keyof OrderDraft, string>>;

/** The staff correct an order: phone, place, note, and the quantities of an unconfirmed cash one. */
export function OrderEditForm({ order, onDone }: { order: AdminOrderDetail; onDone: () => void }) {
  const update = useAdminUpdateOrder(order.id);
  const may = editableOrderFields(order);
  const areas = useAreas();
  const [draft, setDraft] = useState(() => draftOfOrder(order));
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const set = <K extends keyof OrderDraft>(field: K, value: OrderDraft[K]) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };
  const control = (field: 'phone' | 'address' | 'areaId' | 'note') => ({
    id: `order-${field}`,
    value: draft[field],
    'aria-invalid': Boolean(errors[field]),
    'aria-describedby': describedBy(`order-${field}`, errors[field]),
    onChange: (event: { target: { value: string } }) => set(field, event.target.value),
  });

  const { total } = calculateOrderTotals(
    order.items.map((item) => ({
      unitPrice: item.unitPrice,
      quantity: draft.items[item.productId] ?? 0,
    })),
    order.deliveryMethod,
    order.deliveryFee,
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const body = toAdminUpdateOrderBody(draft, order);
    if (Object.keys(body).length === 0) {
      onDone();
      return;
    }
    const parsed = adminUpdateOrderBodySchema.safeParse(body);
    if (!parsed.success) {
      const found: Errors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof OrderDraft;
        found[field] ??= issue.message;
      }
      setErrors(found);
      return;
    }
    setFormError(null);
    update.mutate(body, {
      onSuccess: () => {
        toast.success('অর্ডারের তথ্য সংরক্ষণ হয়েছে');
        onDone();
      },
      onError: (error) => {
        const { code, message } = toApiError(error);
        if (isOrderConflict(code)) onDone();
        else setFormError(message);
      },
    });
  };

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="order-phone" label="ফোন নম্বর" error={errors.phone}>
          <Input
            {...control('phone')}
            type="tel"
            inputMode="tel"
            autoComplete="off"
            className="h-11"
          />
        </FormField>
        {may.address ? (
          <FormField id="order-areaId" label="এলাকা" error={errors.areaId}>
            <Select {...control('areaId')} disabled={!areas.data}>
              {order.area && !areas.data?.some((area) => area.id === order.area?.id) ? (
                <option value={order.area.id}>{order.area.nameBn}</option>
              ) : null}
              {areaRows(areas.data ?? []).map(({ area, depth }) => (
                <option key={area.id} value={area.id}>
                  {'  '.repeat(depth)}
                  {area.nameBn}
                </option>
              ))}
            </Select>
          </FormField>
        ) : null}
      </div>
      {may.address ? (
        <FormField id="order-address" label="ঠিকানা" error={errors.address}>
          <Textarea {...control('address')} rows={2} maxLength={ORDER_ADDRESS_MAX_LENGTH} />
        </FormField>
      ) : null}
      <FormField id="order-note" label="নোট" error={errors.note}>
        <Textarea {...control('note')} rows={2} maxLength={ORDER_NOTE_MAX_LENGTH} />
      </FormField>
      {may.items ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="pb-1 text-sm font-medium">পরিমাণ (০ দিলে পণ্যটা বাদ যাবে)</legend>
          {order.items.map((item) => (
            <label key={item.id} className="flex items-center justify-between gap-3">
              <span className="min-w-0 break-words">
                {item.nameBn}{' '}
                <span className="text-sm text-muted-foreground">{formatTaka(item.unitPrice)}</span>
              </span>
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={99}
                className="h-11 w-24 shrink-0 text-right"
                value={draft.items[item.productId] ?? 0}
                onChange={(event) =>
                  set('items', {
                    ...draft.items,
                    [item.productId]: Math.trunc(Number(event.target.value)) || 0,
                  })
                }
              />
            </label>
          ))}
          <p className="flex justify-between gap-3 border-t pt-2 font-semibold">
            <span>নতুন মোট</span>
            <span>{formatTaka(total)}</span>
          </p>
          {errors.items ? (
            <p role="alert" className="text-sm text-destructive">
              {errors.items}
            </p>
          ) : null}
        </fieldset>
      ) : (
        <p className="text-sm text-muted-foreground">
          পণ্যের পরিমাণ শুধু নগদ টাকার নতুন অর্ডারে বদলানো যায়।
        </p>
      )}
      <FormError message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11 px-4" onClick={onDone}>
          বাতিল
        </Button>
        <Button type="submit" className="h-11 px-5" disabled={update.isPending}>
          {update.isPending ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
        </Button>
      </div>
    </form>
  );
}
