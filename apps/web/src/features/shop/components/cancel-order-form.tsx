'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { cancelOrderBodySchema, isMobileWallet, type Order } from '@mistri/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { toApiError } from '@/lib/api-error';

import { useCancelOrder } from '../hooks';

/** The buyer may cancel until the admin confirms; the reason is required. */
export function CancelOrderForm({ order, onClose }: { order: Order; onClose: () => void }) {
  const cancel = useCancelOrder(order.id);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(cancelOrderBodySchema),
    defaultValues: { reason: '' },
    mode: 'onTouched',
  });
  const error = form.formState.errors.reason?.message;

  const submit = form.handleSubmit((body) => {
    setFormError(null);
    cancel.mutate(body, {
      onSuccess: onClose,
      onError: (failure) => {
        const apiError = toApiError(failure);
        const reason = apiError.fieldErrors().reason;
        if (reason) form.setError('reason', { type: 'server', message: reason });
        else setFormError(apiError.message);
      },
    });
  });

  return (
    <Card className="border-destructive">
      <CardContent>
        <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          <h2 className="text-lg font-semibold">অর্ডার বাতিল করবেন?</h2>
          <p className="text-muted-foreground">
            বাতিল করলে আর ফেরানো যাবে না।
            {isMobileWallet(order.paymentMethod)
              ? ' টাকা পাঠিয়ে থাকলে অ্যাডমিন মিলিয়ে দেখে ফেরত দেবেন।'
              : ''}
          </p>
          <FormError message={formError} />
          <FormField id="reason" label="কেন বাতিল করছেন" error={error}>
            <Textarea
              id="reason"
              rows={3}
              autoFocus
              placeholder="যেমন: ভুল জিনিস অর্ডার দিয়েছি"
              aria-invalid={Boolean(error)}
              aria-describedby={describedBy('reason', error)}
              {...form.register('reason')}
            />
          </FormField>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant="destructive"
              className="h-11 px-5"
              disabled={cancel.isPending}
            >
              {cancel.isPending ? 'পাঠানো হচ্ছে…' : 'হ্যাঁ, বাতিল করুন'}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 px-5"
              disabled={cancel.isPending}
              onClick={onClose}
            >
              না, রেখে দিন
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
