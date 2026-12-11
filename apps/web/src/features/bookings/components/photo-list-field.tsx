'use client';

import { toBanglaDigits, type UploadPurpose } from '@mistri/shared';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { useId, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useUploadPhoto } from '@/features/worker-apply/hooks';
import { toApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import type { FormPhoto } from '../schemas';

/** Several photos (booking request, before or after the work), each uploaded once picked. */
export function PhotoListField({
  label,
  hint,
  purpose,
  value,
  onChange,
  max,
  error,
}: {
  label: string;
  hint?: string;
  purpose: UploadPurpose;
  value: FormPhoto[];
  onChange: (photos: FormPhoto[]) => void;
  max: number;
  error?: string;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useUploadPhoto(purpose);
  const full = value.length >= max;
  const message = upload.error ? toApiError(upload.error).message : error;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {value.length > 0 || upload.isPending ? (
        <ul className="flex flex-wrap gap-2">
          {value.map((photo, i) => (
            <li key={photo.key} className="relative size-24 overflow-hidden rounded-lg bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local blob: preview */}
              <img
                src={photo.previewUrl}
                alt={`ছবি ${toBanglaDigits(i + 1)}`}
                className="size-full object-cover"
              />
              <button
                type="button"
                aria-label={`ছবি ${toBanglaDigits(i + 1)} সরান`}
                className="absolute top-1 right-1 flex size-7 items-center justify-center rounded-full bg-foreground text-background outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                onClick={() => onChange(value.filter((p) => p.key !== photo.key))}
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
          {upload.isPending ? (
            <li className="flex size-24 items-center justify-center rounded-lg bg-muted">
              <Loader2 className="size-5 animate-spin text-primary" aria-hidden />
              <span className="sr-only">আপলোড হচ্ছে…</span>
            </li>
          ) : null}
        </ul>
      ) : null}
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-invalid={Boolean(message)}
        aria-describedby={`${id}-message`}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          upload.mutate(file, { onSuccess: (photo) => onChange([...value, photo]) });
        }}
      />
      <Button
        type="button"
        variant="outline"
        className="h-10 w-fit"
        disabled={upload.isPending || full}
        onClick={() => inputRef.current?.click()}
      >
        <ImagePlus aria-hidden />
        ছবি দিন
      </Button>
      <p
        id={`${id}-message`}
        aria-live="polite"
        className={cn('text-sm', message ? 'text-destructive' : 'text-muted-foreground')}
      >
        {message ??
          `${hint ? `${hint} ` : ''}${toBanglaDigits(value.length)}/${toBanglaDigits(max)}টা ছবি`}
      </p>
    </div>
  );
}
