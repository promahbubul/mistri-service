'use client';

import {
  BOOKING_ADDRESS_MAX_LENGTH,
  BOOKING_DESCRIPTION_MAX_LENGTH,
  editableBookingFields,
  staffScheduleProblem,
  type AdminCreateBookingBody,
  type AdminUpdateBookingBody,
  type Booking,
} from '@/contracts';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { dayOptions, dhakaDayTime, timeOptions } from '@/features/bookings/schedule';
import { areaRows } from '@/features/worker-search/area-rows';
import { useAreas, useSkills } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';
import { formatDate, formatTime } from '@/lib/format';

import {
  draftFieldOf,
  draftOfBooking,
  emptyBookingDraft,
  toAdminCreateBody,
  toAdminUpdateBody,
  type BookingDraft,
  type BookingDraftErrors,
} from '../draft';
import { useAdminCreateBooking, useAdminUpdateBooking } from '../hooks';

const staffBlocked = (at: string, now: Date) => staffScheduleProblem(at, now) !== null;

/** The staff correct a booking: whatever its status still allows. */
export function BookingEditForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const update = useAdminUpdateBooking(booking.id);
  return (
    <DraftForm<AdminUpdateBookingBody>
      booking={booking}
      pending={update.isPending}
      check={(draft) => toAdminUpdateBody(draft, booking, new Date())}
      onCancel={onDone}
      onSave={(body, onError) => {
        if (Object.keys(body).length === 0) {
          onDone();
          return;
        }
        update.mutate(body, {
          onSuccess: () => {
            toast.success('বুকিংয়ের তথ্য সংরক্ষণ হয়েছে');
            onDone();
          },
          onError,
        });
      }}
    />
  );
}

/** A booking the customer gave by phone. */
export function NewBookingForm({
  customerId,
  onCreated,
  onCancel,
}: {
  customerId: string;
  onCreated: (booking: Booking) => void;
  onCancel: () => void;
}) {
  const create = useAdminCreateBooking();
  return (
    <DraftForm<AdminCreateBookingBody>
      pending={create.isPending}
      check={(draft) => toAdminCreateBody(draft, customerId, new Date())}
      onCancel={onCancel}
      onSave={(body, onError) => create.mutate(body, { onSuccess: onCreated, onError })}
    />
  );
}

function DraftForm<Body>({
  booking,
  pending,
  check,
  onSave,
  onCancel,
}: {
  booking?: Booking;
  pending: boolean;
  check: (draft: BookingDraft) => { body: Body } | { errors: BookingDraftErrors };
  onSave: (body: Body, onError: (error: unknown) => void) => void;
  onCancel: () => void;
}) {
  const skills = useSkills();
  const areas = useAreas();
  // The clock when the form opened, so the slots do not change under the cursor.
  const [now] = useState(() => new Date());
  const [draft, setDraft] = useState(() => (booking ? draftOfBooking(booking) : emptyBookingDraft));
  const [errors, setErrors] = useState<BookingDraftErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const may = booking
    ? editableBookingFields(booking.status)
    : { details: true, scheduledAt: true, finalAmount: false };

  if (skills.isPending || areas.isPending) {
    return (
      <div aria-busy className="h-72 animate-pulse rounded-lg bg-muted">
        <span className="sr-only">ফর্ম আনা হচ্ছে…</span>
      </div>
    );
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

  const set = (field: keyof BookingDraft, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };
  /** The wiring every control shares. */
  const control = (field: keyof BookingDraft) => ({
    id: `booking-${field}`,
    value: draft[field],
    'aria-invalid': Boolean(errors[field]),
    'aria-describedby': describedBy(`booking-${field}`, errors[field]),
    onChange: (event: { target: { value: string } }) => set(field, event.target.value),
  });

  // The booking's own day and time stay in the lists, also when they are over or off the slots.
  const saved = booking ? dhakaDayTime(booking.scheduledAt) : null;
  const days = dayOptions(now);
  if (booking && saved && !days.some((day) => day.value === saved.day)) {
    days.unshift({ value: saved.day, label: formatDate(booking.scheduledAt) });
  }
  const times = draft.day ? timeOptions(draft.day, now, staffBlocked) : [];
  if (booking && saved && draft.day === saved.day) {
    const own = times.find((slot) => slot.value === saved.time);
    if (own) own.disabled = false;
    else {
      times.unshift({
        value: saved.time,
        label: formatTime(booking.scheduledAt),
        disabled: false,
      });
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = check(draft);
    if ('errors' in result) {
      setErrors(result.errors);
      return;
    }
    setFormError(null);
    onSave(result.body, (error) => {
      const apiError = toApiError(error);
      const found: BookingDraftErrors = {};
      for (const [path, message] of Object.entries(apiError.fieldErrors())) {
        const field = draftFieldOf(path);
        if (field) found[field] = apiError.code === 'WORKER_SCHEDULE_CLASH' ? undefined : message;
      }
      setErrors(found);
      if (!Object.values(found).some(Boolean)) setFormError(apiError.message);
    });
  };

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        {booking ? null : (
          <FormField id="booking-skillId" label="কাজের বিভাগ" error={errors.skillId}>
            <Select {...control('skillId')}>
              <option value="">বিভাগ বাছুন</option>
              {skills.data.map((skill) => (
                <option key={skill.id} value={skill.id}>
                  {skill.nameBn}
                </option>
              ))}
            </Select>
          </FormField>
        )}
        {may.details ? (
          <FormField id="booking-areaId" label="এলাকা" error={errors.areaId}>
            <Select {...control('areaId')}>
              <option value="">এলাকা বাছুন</option>
              {booking && !areas.data.some((area) => area.id === booking.area.id) ? (
                <option value={booking.area.id}>{booking.area.nameBn}</option>
              ) : null}
              {areaRows(areas.data).map(({ area, depth }) => (
                <option key={area.id} value={area.id}>
                  {'  '.repeat(depth)}
                  {area.nameBn}
                </option>
              ))}
            </Select>
          </FormField>
        ) : null}
        {may.scheduledAt ? (
          <>
            <FormField id="booking-day" label="কোন দিন" error={errors.day}>
              <Select
                {...control('day')}
                onChange={(event) => {
                  const day = event.target.value;
                  set('day', day);
                  const same = timeOptions(day, now, staffBlocked).find(
                    (slot) => slot.value === draft.time,
                  );
                  if (same?.disabled) set('time', '');
                }}
              >
                <option value="">দিন বাছুন</option>
                {days.map((day) => (
                  <option key={day.value} value={day.value}>
                    {day.label}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="booking-time" label="কয়টায়" error={errors.time}>
              <Select {...control('time')} disabled={!draft.day}>
                <option value="">সময় বাছুন</option>
                {times
                  .filter((slot) => !slot.disabled)
                  .map((slot) => (
                    <option key={slot.value} value={slot.value}>
                      {slot.label}
                    </option>
                  ))}
              </Select>
            </FormField>
          </>
        ) : null}
        {may.finalAmount ? (
          <FormField id="booking-amount" label="মোট বিল (টাকা)" error={errors.amount}>
            <Input {...control('amount')} inputMode="numeric" autoComplete="off" className="h-11" />
          </FormField>
        ) : null}
      </div>
      {may.details ? (
        <>
          <FormField id="booking-address" label="ঠিকানা" error={errors.address}>
            <Textarea
              {...control('address')}
              rows={2}
              maxLength={BOOKING_ADDRESS_MAX_LENGTH}
              placeholder="বাড়ি, রাস্তা, কোনো চেনা জায়গার পাশে"
            />
          </FormField>
          <FormField id="booking-description" label="কাজের বিবরণ" error={errors.description}>
            <Textarea
              {...control('description')}
              rows={4}
              maxLength={BOOKING_DESCRIPTION_MAX_LENGTH}
            />
          </FormField>
        </>
      ) : null}
      <FormError message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11 px-4" onClick={onCancel}>
          বাতিল
        </Button>
        <Button type="submit" className="h-11 px-5" disabled={pending}>
          {pending ? 'সংরক্ষণ হচ্ছে…' : booking ? 'সংরক্ষণ করুন' : 'বুকিং দিন'}
        </Button>
      </div>
    </form>
  );
}
