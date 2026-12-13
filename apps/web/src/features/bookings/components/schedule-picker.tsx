'use client';

import { BOOKING_MIN_LEAD_MINUTES, toBanglaDigits } from '@mistri/shared';
import { useState } from 'react';
import { useController } from 'react-hook-form';

import { cn } from '@/lib/utils';

import { dayOptions, timeOptions } from '../schedule';
import type { BookingForm } from '../schemas';

import { Chip } from './chip';

/** Day chips (scroll sideways on a phone), then the half-hour slots of that day. */
export function SchedulePicker({ form }: { form: BookingForm }) {
  // The clock when the form opened, so the slots do not change while the customer is choosing.
  // The form checks the real time again on submit.
  const [now] = useState(() => new Date());
  const day = useController({ control: form.control, name: 'day' });
  const time = useController({ control: form.control, name: 'time' });
  const slots = day.field.value ? timeOptions(day.field.value, now) : [];
  const timeMessage = time.fieldState.error?.message;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium">কোন দিন?</p>
      <div
        role="group"
        aria-label="দিন"
        className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap"
      >
        {dayOptions(now).map((option) => (
          <Chip
            key={option.value}
            selected={day.field.value === option.value}
            onClick={() => {
              day.field.onChange(option.value);
              day.field.onBlur();
              // A time picked for another day may not exist (or be too soon) on this one.
              const same = timeOptions(option.value, now).find(
                (slot) => slot.value === time.field.value,
              );
              if (!same || same.disabled) time.field.onChange('');
            }}
          >
            {option.label}
          </Chip>
        ))}
      </div>
      {day.fieldState.error ? (
        <p className="text-sm text-destructive">{day.fieldState.error.message}</p>
      ) : null}
      {day.field.value ? (
        <>
          <p className="text-sm font-medium">কয়টায়?</p>
          {slots.every((slot) => slot.disabled) ? (
            <p className="text-muted-foreground">এই দিনে আর সময় নেই। পরের কোনো দিন বাছুন।</p>
          ) : (
            <div role="group" aria-label="সময়" className="flex flex-wrap gap-2">
              {slots.map((slot) => (
                <Chip
                  key={slot.value}
                  selected={time.field.value === slot.value}
                  disabled={slot.disabled}
                  onClick={() => {
                    time.field.onChange(slot.value);
                    time.field.onBlur();
                  }}
                >
                  {slot.label}
                </Chip>
              ))}
            </div>
          )}
        </>
      ) : null}
      <p
        aria-live="polite"
        className={cn('text-sm', timeMessage ? 'text-destructive' : 'text-muted-foreground')}
      >
        {timeMessage ??
          `এখন থেকে অন্তত ${toBanglaDigits(BOOKING_MIN_LEAD_MINUTES)} মিনিট পরের সময় বাছুন, যাতে অ্যাডমিন মিস্ত্রী ঠিক করতে পারেন।`}
      </p>
    </div>
  );
}
