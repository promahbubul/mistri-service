'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  BOOKING_MAX_PHOTOS,
  buildAreaTree,
  toBanglaDigits,
  type Area,
  type AreaNode,
  type Skill,
} from '@mistri/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { recheckOnChange } from '@/features/worker-apply/schemas';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { useAreas, useSkills, useWorkerProfile } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useCreateBooking } from '../hooks';
import { dhakaToUtc } from '../schedule';
import {
  bookingFormSchema,
  emptyBookingForm,
  formFieldOf,
  toCreateBody,
  type BookingForm as BookingFormApi,
  type BookingFormData,
  type BookingFormValues,
} from '../schemas';

import { Chip } from './chip';
import { DetailRow } from './detail-row';
import { PhotoListField } from './photo-list-field';
import { SchedulePicker } from './schedule-picker';

/** A double click on "পরের ধাপ" must not land on "বুকিং দিন" and skip the review. */
const SUBMIT_GUARD_MS = 700;

const toId = (value: string | null) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : undefined;
};

/** /book?skill=1&area=2&worker=<id>: every part is optional. */
export function BookingFormPage() {
  const search = useSearchParams();
  return (
    <BookingForm
      start={{
        skillId: toId(search.get('skill')),
        areaId: toId(search.get('area')),
        requestedWorkerId: search.get('worker') || undefined,
      }}
    />
  );
}

/** "মিস্ত্রী বুক করুন": the form, then everything on one screen before it is sent. */
export function BookingForm({ start }: { start: Parameters<typeof emptyBookingForm>[0] }) {
  const router = useRouter();
  const create = useCreateBooking();
  const [step, setStep] = useState<0 | 1>(0);
  const [formError, setFormError] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const reviewOpenedAt = useRef(0);
  const form = useForm<BookingFormValues, unknown, BookingFormData>({
    resolver: zodResolver(bookingFormSchema),
    defaultValues: emptyBookingForm(start),
    mode: 'onTouched',
  });

  const goTo = (next: 0 | 1) => {
    if (next === 1) reviewOpenedAt.current = Date.now();
    setStep(next);
    topRef.current?.scrollIntoView({ block: 'start' });
  };

  const onValid = (data: BookingFormData) => {
    setFormError(null);
    create.mutate(toCreateBody(data), {
      onSuccess: (booking) => router.replace(`/booking/${booking.id}`),
      onError: (error) => {
        const apiError = toApiError(error);
        let placed = false;
        for (const [path, message] of Object.entries(apiError.fieldErrors())) {
          const field = formFieldOf(path);
          if (field) {
            form.setError(field, { type: 'server', message });
            placed = true;
          }
        }
        if (placed) goTo(0);
        else setFormError(apiError.message);
      },
    });
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (step === 0) void form.handleSubmit(() => goTo(1))();
        else if (Date.now() - reviewOpenedAt.current > SUBMIT_GUARD_MS) {
          void form.handleSubmit(onValid, () => goTo(0))();
        }
      }}
    >
      <div ref={topRef} className="flex scroll-mt-20 flex-col gap-1.5">
        <p className="text-sm text-muted-foreground">
          ধাপ {toBanglaDigits(step + 1)}/{toBanglaDigits(2)}
        </p>
        <div
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={2}
          aria-valuenow={step + 1}
          aria-label="বুকিংয়ের ধাপ"
          className="flex gap-1"
        >
          {[0, 1].map((i) => (
            <span
              key={i}
              className={cn('h-1.5 flex-1 rounded-full', i <= step ? 'bg-primary' : 'bg-muted')}
            />
          ))}
        </div>
        <h2 className="text-lg font-semibold">
          {step === 0 ? 'কী কাজ, কোথায়, কখন' : 'একবার দেখে নিন'}
        </h2>
      </div>

      {step === 0 ? (
        <Fields form={form} />
      ) : (
        <>
          <FormError message={formError} />
          <Review form={form} onEdit={() => goTo(0)} />
        </>
      )}

      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t bg-card px-4 py-3 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
        {step === 1 ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-11 flex-1 sm:flex-none"
            disabled={create.isPending}
            onClick={() => goTo(0)}
          >
            আগের ধাপ
          </Button>
        ) : null}
        {step === 1 ? (
          <Button
            key="submit"
            type="submit"
            variant="action"
            size="lg"
            className="h-11 flex-1 sm:flex-none"
            disabled={create.isPending}
          >
            {create.isPending ? 'পাঠানো হচ্ছে…' : 'বুকিং দিন'}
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

/** Parents before children; children are indented in the <select>. */
function flatten(nodes: AreaNode[], depth = 0): { area: Area; depth: number }[] {
  return nodes.flatMap((node) => [{ area: node, depth }, ...flatten(node.children, depth + 1)]);
}

function Fields({ form }: { form: BookingFormApi }) {
  const skills = useSkills();
  const areas = useAreas();
  const areaRows = useMemo(() => flatten(buildAreaTree(areas.data ?? [])), [areas.data]);
  const workerId = useWatch({ control: form.control, name: 'requestedWorkerId' });
  const { register, formState } = form;
  const errors = formState.errors;

  if (skills.isPending || areas.isPending) {
    return <div aria-busy className="h-96 animate-pulse rounded-xl bg-muted" />;
  }
  if (skills.isError || areas.isError) {
    return (
      <ErrorState
        message={toApiError(skills.error ?? areas.error).message}
        onRetry={() => {
          void skills.refetch();
          void areas.refetch();
        }}
      />
    );
  }

  return (
    <>
      {workerId ? (
        <RequestedWorker
          workerId={workerId}
          form={form}
          skills={skills.data}
          onRemove={() => form.setValue('requestedWorkerId', null)}
        />
      ) : (
        <SkillCard form={form} skills={skills.data} />
      )}

      <Card>
        <CardContent className="flex flex-col gap-4">
          <h3 className="text-lg font-semibold">কোথায়?</h3>
          <FormField id="areaId" label="এলাকা" error={errors.areaId?.message}>
            <Controller
              control={form.control}
              name="areaId"
              render={({ field }) => (
                <select
                  id="areaId"
                  className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm"
                  value={field.value ?? ''}
                  aria-invalid={Boolean(errors.areaId)}
                  aria-describedby={describedBy('areaId', errors.areaId?.message)}
                  onChange={(event) => {
                    field.onChange(event.target.value ? Number(event.target.value) : null);
                    field.onBlur();
                  }}
                  onBlur={field.onBlur}
                >
                  <option value="">এলাকা বাছুন</option>
                  {areaRows.map(({ area, depth }) => (
                    <option key={area.id} value={area.id}>
                      {'  '.repeat(depth)}
                      {area.nameBn}
                    </option>
                  ))}
                </select>
              )}
            />
          </FormField>
          <FormField id="address" label="ঠিকানা" error={errors.address?.message}>
            <Textarea
              id="address"
              rows={2}
              placeholder="বাড়ি, রাস্তা, কোনো চেনা জায়গার পাশে"
              aria-invalid={Boolean(errors.address)}
              aria-describedby={describedBy('address', errors.address?.message)}
              {...register('address', recheckOnChange(form, 'address'))}
            />
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4">
          <h3 className="text-lg font-semibold">কী সমস্যা?</h3>
          <FormField id="description" label="কাজের বিবরণ" error={errors.description?.message}>
            <Textarea
              id="description"
              rows={4}
              placeholder="যেমন: রান্নাঘরের কল দিয়ে পানি পড়ছে, পাইপও পুরোনো"
              aria-invalid={Boolean(errors.description)}
              aria-describedby={describedBy('description', errors.description?.message)}
              {...register('description', recheckOnChange(form, 'description'))}
            />
          </FormField>
          <Controller
            control={form.control}
            name="photos"
            render={({ field, fieldState }) => (
              <PhotoListField
                label="সমস্যার ছবি (না দিলেও চলবে)"
                hint="ছবি দেখলে মিস্ত্রী আগে থেকে বুঝতে পারেন।"
                purpose="BOOKING_REQUEST"
                value={field.value}
                onChange={(photos) => {
                  field.onChange(photos);
                  field.onBlur();
                }}
                max={BOOKING_MAX_PHOTOS}
                error={fieldState.error?.message}
              />
            )}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4">
          <h3 className="text-lg font-semibold">কখন?</h3>
          <SchedulePicker form={form} />
        </CardContent>
      </Card>
    </>
  );
}

function RequestedWorker({
  workerId,
  form,
  skills,
  onRemove,
}: {
  workerId: string;
  form: BookingFormApi;
  skills: Skill[];
  onRemove: () => void;
}) {
  const worker = useWorkerProfile(workerId);
  return (
    <>
      <Card className="border-primary bg-primary/5">
        <CardContent className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">আপনি যে মিস্ত্রীকে চেয়েছেন</p>
          <p className="text-lg font-semibold">
            {worker.data ? `${worker.data.name} · ${worker.data.workerCode}` : '…'}
          </p>
          <p className="text-sm text-muted-foreground">
            তিনি সেই সময়ে ব্যস্ত থাকলে অ্যাডমিন আপনাকে জানিয়ে অন্য মিস্ত্রী দেবেন।
          </p>
          <Button type="button" variant="link" className="w-fit px-0" onClick={onRemove}>
            যেকোনো মিস্ত্রী হলেই চলবে
          </Button>
        </CardContent>
      </Card>
      {/* Only what this worker does; every skill if the profile could not be loaded. */}
      <SkillCard form={form} skills={worker.data?.skills ?? skills} />
    </>
  );
}

function SkillCard({ form, skills }: { form: BookingFormApi; skills: Skill[] }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <h3 className="text-lg font-semibold">কী কাজ?</h3>
        <Controller
          control={form.control}
          name="skillId"
          render={({ field, fieldState }) => (
            <>
              <div role="group" aria-label="কাজের বিভাগ" className="flex flex-wrap gap-2">
                {skills.map((skill) => {
                  const selected = field.value === skill.id;
                  return (
                    <Chip
                      key={skill.id}
                      selected={selected}
                      onClick={() => {
                        field.onChange(skill.id);
                        field.onBlur();
                      }}
                    >
                      <SkillIcon
                        name={skill.icon}
                        className={cn('size-4', selected ? '' : 'text-primary')}
                      />
                      {skill.nameBn}
                    </Chip>
                  );
                })}
              </div>
              {fieldState.error ? (
                <p className="text-sm text-destructive">{fieldState.error.message}</p>
              ) : null}
            </>
          )}
        />
      </CardContent>
    </Card>
  );
}

function Review({ form, onEdit }: { form: BookingFormApi; onEdit: () => void }) {
  const values = useWatch({ control: form.control });
  const skills = useSkills();
  const areas = useAreas();
  const at = values.day && values.time ? dhakaToUtc(values.day, values.time) : '';

  return (
    <>
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <h3 className="flex-1 text-lg font-semibold">আপনার বুকিং</h3>
            <Button type="button" variant="link" onClick={onEdit} aria-label="বুকিং বদলান">
              বদলান
            </Button>
          </div>
          <dl className="grid gap-3 sm:grid-cols-2">
            <DetailRow
              label="কাজ"
              value={skills.data?.find((s) => s.id === values.skillId)?.nameBn ?? '—'}
            />
            <DetailRow label="কখন" value={at ? formatDateTime(at) : '—'} />
            <DetailRow
              label="এলাকা"
              value={areas.data?.find((a) => a.id === values.areaId)?.nameBn ?? '—'}
            />
            <DetailRow label="ঠিকানা" value={values.address?.trim() || '—'} />
            <DetailRow
              label="কাজের বিবরণ"
              value={values.description?.trim() || '—'}
              className="sm:col-span-2"
            />
          </dl>
          {values.photos && values.photos.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {values.photos.map((photo, i) => (
                <li key={photo.key ?? i}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local blob: preview */}
                  <img
                    src={photo.previewUrl}
                    alt="সমস্যার ছবি"
                    className="size-20 rounded-lg bg-muted object-cover"
                  />
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">
        বুকিং দেওয়ার পর অ্যাডমিন একজন যাচাই করা মিস্ত্রী ঠিক করবেন। মিস্ত্রী কাজটা নিলে আপনি তার ফোন নম্বর
        দেখতে পাবেন। কাজ শেষে মিস্ত্রী বিল জানাবেন, টাকা সরাসরি মিস্ত্রীকে দেবেন।
      </p>
    </>
  );
}
