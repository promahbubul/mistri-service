'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { toBanglaDigits } from '@/contracts';
import { useRef, useState } from 'react';
import { Controller, useForm, type FieldErrors } from 'react-hook-form';

import { FormError } from '@/components/form/form-error';
import { Button } from '@/components/ui/button';
import { toApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import { useApplyAsWorker } from '../hooks';
import {
  APPLY_STEPS,
  applyFormSchema,
  asProfileForm,
  formFieldOfApiPath,
  stepOfField,
  toApplyBody,
  type ApplyField,
  type ApplyFormData,
  type ApplyFormValues,
  type ApplyForm,
} from '../schemas';

import { DetailsStep } from './details-step';
import { IdentityStep } from './identity-step';
import { PhotoField } from './photo-field';
import { ReviewStep } from './review-step';
import { WorkStep } from './work-step';

const LAST_STEP = APPLY_STEPS.length - 1;
/** A double click on "পরের ধাপ" must not land on "আবেদন জমা দিন" and skip the review. */
const SUBMIT_GUARD_MS = 700;

/** Messages for the errors a worker can do something about. */
const APPLY_MESSAGES: Record<string, { field?: ApplyField; message: string }> = {
  NID_ALREADY_REGISTERED: {
    field: 'nidNumber',
    message: 'এই NID দিয়ে আগেই একজন মিস্ত্রী নিবন্ধিত আছেন। ভুল মনে হলে সাপোর্টে ফোন করুন।',
  },
  WORKER_ALREADY_APPLIED: { message: 'আপনার আবেদন আগেই জমা হয়েছে।' },
};

/** Four steps, each checked before the next; `onDone` after the API accepted it. */
export function ApplyWizard({ initial, onDone }: { initial: ApplyFormValues; onDone: () => void }) {
  const apply = useApplyAsWorker();
  const [step, setStep] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const reviewOpenedAt = useRef(0);
  const form = useForm<ApplyFormValues, unknown, ApplyFormData>({
    resolver: zodResolver(applyFormSchema),
    defaultValues: initial,
    mode: 'onTouched',
  });

  const goTo = (next: number) => {
    if (next === LAST_STEP) reviewOpenedAt.current = Date.now();
    setStep(next);
    topRef.current?.scrollIntoView({ block: 'start' });
  };

  const next = async () => {
    if (await form.trigger(APPLY_STEPS[step]?.fields ?? [], { shouldFocus: true })) goTo(step + 1);
  };

  /** Back to the first step that has a problem. */
  const showFirstProblem = (fields: ApplyField[]) => {
    const steps = fields.map(stepOfField).filter((i) => i >= 0);
    if (steps.length > 0) goTo(Math.min(...steps));
  };

  const onValid = (data: ApplyFormData) => {
    setFormError(null);
    apply.mutate(toApplyBody(data), {
      onSuccess: onDone,
      onError: (error) => {
        const apiError = toApiError(error);
        const known = APPLY_MESSAGES[apiError.code];
        if (known?.field) {
          form.setError(known.field, { type: 'server', message: known.message });
          showFirstProblem([known.field]);
          return;
        }
        const placed: ApplyField[] = [];
        for (const [path, message] of Object.entries(apiError.fieldErrors())) {
          const field = formFieldOfApiPath(path);
          if (field) {
            form.setError(field, { type: 'server', message });
            placed.push(field);
          }
        }
        if (placed.length > 0) showFirstProblem(placed);
        else setFormError(known?.message ?? apiError.message);
      },
    });
  };
  const onInvalid = (errors: FieldErrors<ApplyFormValues>) =>
    showFirstProblem(Object.keys(errors) as ApplyField[]);

  const current = APPLY_STEPS[step] ?? APPLY_STEPS[0]!;

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (step !== LAST_STEP) void next();
        else if (Date.now() - reviewOpenedAt.current > SUBMIT_GUARD_MS) {
          void form.handleSubmit(onValid, onInvalid)();
        }
      }}
    >
      <div ref={topRef} className="flex scroll-mt-20 flex-col gap-1.5">
        <p className="text-sm text-muted-foreground">
          ধাপ {toBanglaDigits(step + 1)}/{toBanglaDigits(APPLY_STEPS.length)}
        </p>
        <div
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={APPLY_STEPS.length}
          aria-valuenow={step + 1}
          aria-label="আবেদনের ধাপ"
          className="flex gap-1"
        >
          {APPLY_STEPS.map((s, i) => (
            <span
              key={s.title}
              className={cn('h-1.5 flex-1 rounded-full', i <= step ? 'bg-primary' : 'bg-muted')}
            />
          ))}
        </div>
        <h2 className="text-lg font-semibold">{current.title}</h2>
      </div>

      {step === LAST_STEP ? <FormError message={formError} /> : null}
      {step === 0 ? <WorkStep form={asProfileForm(form)} /> : null}
      {step === 1 ? (
        <DetailsStep form={asProfileForm(form)} certificate={<CertificateField form={form} />} />
      ) : null}
      {step === 2 ? <IdentityStep form={form} /> : null}
      {step === LAST_STEP ? <ReviewStep form={form} onEdit={goTo} /> : null}

      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t bg-card px-4 py-3 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
        {step > 0 ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-11 flex-1 sm:flex-none"
            disabled={apply.isPending}
            onClick={() => goTo(step - 1)}
          >
            আগের ধাপ
          </Button>
        ) : null}
        {step === LAST_STEP ? (
          <Button
            key="submit"
            type="submit"
            variant="action"
            size="lg"
            className="h-11 flex-1 sm:flex-none"
            disabled={apply.isPending}
          >
            {apply.isPending ? 'জমা হচ্ছে…' : 'আবেদন জমা দিন'}
          </Button>
        ) : (
          <Button key="next" type="submit" size="lg" className="h-11 flex-1 sm:flex-none">
            পরের ধাপ
          </Button>
        )}
      </div>
    </form>
  );
}

/** The degree certificate: private like the NID, only the admin looks at it. */
function CertificateField({ form }: { form: ApplyForm }) {
  return (
    <Controller
      control={form.control}
      name="engineer.certificate"
      render={({ field, fieldState }) => (
        <PhotoField
          label="ডিগ্রির সার্টিফিকেটের ছবি"
          hint="গোপন রাখা হয়, শুধু অ্যাডমিন যাচাইয়ের জন্য দেখবেন"
          purpose="CERTIFICATE"
          value={field.value}
          onChange={(photo) => {
            field.onChange(photo);
            field.onBlur();
          }}
          error={fieldState.error?.message}
        />
      )}
    />
  );
}
