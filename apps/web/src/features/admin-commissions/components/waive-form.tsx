'use client';

import {
  WAIVE_REASON_MAX_LENGTH,
  formatTaka,
  waiveCommissionBodySchema,
  type AdminCommission,
} from '@/contracts';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { FormField, describedBy } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { toApiError } from '@/lib/api-error';

import { useWaiveCommission } from '../hooks';

/** "মওকুফ করুন", then the reason. It cannot be undone, so it always takes the second step. */
export function WaiveForm({ commission }: { commission: AdminCommission }) {
  const waive = useWaiveCommission();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const reasonId = `waive-reason-${commission.id}`;

  const toggle = (next: boolean) => {
    setOpen(next);
    setReasonError(undefined);
    setFormError(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = waiveCommissionBodySchema.safeParse({ reason });
    if (!parsed.success) {
      setReasonError(parsed.error.issues[0]?.message);
      return;
    }
    setFormError(null);
    waive.mutate(
      { id: commission.id, ...parsed.data },
      {
        onSuccess: ({ amount }) => {
          // Filters that show every status keep this card, so the form must close itself.
          toggle(false);
          toast.success(`${formatTaka(amount)} কমিশন মওকুফ হয়েছে`);
        },
        onError: (error) => {
          const apiError = toApiError(error);
          // This form goes away when the list shows the commission as it is now.
          if (apiError.code === 'COMMISSION_NOT_DUE') toast.error(apiError.message);
          else setFormError(apiError.message);
        },
      },
    );
  };

  return (
    <>
      <Button variant="outline" className="h-10 w-fit px-4" onClick={() => toggle(true)}>
        মওকুফ করুন
      </Button>
      <FormDialog
        open={open}
        onOpenChange={toggle}
        title="কমিশন মওকুফ"
        description={`${commission.worker.name ?? commission.worker.workerCode} · ${formatTaka(commission.amount)}`}
      >
        <form noValidate className="flex flex-col gap-3" onSubmit={submit}>
          <FormField
            id={reasonId}
            label="মওকুফের কারণ"
            error={reasonError}
            hint={`মিস্ত্রীকে এই ${formatTaka(commission.amount)} আর দিতে হবে না। একবার মওকুফ করলে আর ফেরানো যাবে না।`}
          >
            <Textarea
              id={reasonId}
              autoFocus
              rows={2}
              maxLength={WAIVE_REASON_MAX_LENGTH}
              placeholder="যেমন: গ্রাহক পুরো টাকা দেননি"
              value={reason}
              aria-invalid={Boolean(reasonError)}
              aria-describedby={describedBy(reasonId, reasonError, 'hint')}
              onChange={(event) => {
                setReason(event.target.value);
                setReasonError(undefined);
              }}
            />
          </FormField>
          <FormError message={formError} />
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant="destructive"
              size="lg"
              className="h-11 px-5"
              disabled={waive.isPending}
            >
              {waive.isPending ? 'জমা হচ্ছে…' : 'মওকুফ নিশ্চিত করুন'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11 px-5"
              disabled={waive.isPending}
              onClick={() => toggle(false)}
            >
              ফিরে যান
            </Button>
          </div>
        </form>
      </FormDialog>
    </>
  );
}
