'use client';

import type { UploadPurpose } from '@/contracts';
import { ImagePlus, Loader2 } from 'lucide-react';
import { useId, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { toApiError } from '@/lib/api-error';
import type { UploadedPhoto } from '@/lib/upload';
import { cn } from '@/lib/utils';

import { useUploadPhoto } from '../hooks';

/** One photo: preview, a file picker (the phone offers the camera too), upload in the background. */
export function PhotoField({
  label,
  hint,
  purpose,
  currentUrl = null,
  value,
  onChange,
  error,
  shape = 'wide',
}: {
  label: string;
  hint?: string;
  purpose: UploadPurpose;
  /** The photo saved before, shown until a new one is chosen. */
  currentUrl?: string | null;
  value: UploadedPhoto | null;
  onChange: (photo: UploadedPhoto | null) => void;
  error?: string;
  /** wide for documents (NID card), square for a face photo. */
  shape?: 'wide' | 'square';
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useUploadPhoto(purpose);
  const message = upload.error ? toApiError(upload.error).message : error;
  const shown = value?.previewUrl ?? currentUrl;
  const messageId = `${id}-message`;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div
        className={cn(
          'relative flex items-center justify-center overflow-hidden rounded-lg border border-dashed bg-muted',
          shape === 'square' ? 'size-32' : 'aspect-[1.6] w-full max-w-sm',
          message ? 'border-destructive' : 'border-border',
        )}
      >
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview or a Cloudinary URL
          <img
            src={shown}
            alt={`${label}: দেওয়া ছবি`}
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          <ImagePlus className="size-8 text-muted-foreground" strokeWidth={1.5} aria-hidden />
        )}
        {upload.isPending ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-foreground/55 text-sm text-background">
            <Loader2 className="size-5 animate-spin" aria-hidden />
            আপলোড হচ্ছে…
          </div>
        ) : null}
      </div>
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-invalid={Boolean(message)}
        aria-describedby={message || hint ? messageId : undefined}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          upload.mutate(file, {
            onSuccess: (photo) => {
              if (value) URL.revokeObjectURL(value.previewUrl);
              onChange(photo);
            },
          });
        }}
      />
      <Button
        type="button"
        variant="outline"
        className="h-10 w-fit"
        disabled={upload.isPending}
        onClick={() => inputRef.current?.click()}
      >
        <ImagePlus aria-hidden />
        {shown ? 'ছবি বদলান' : 'ছবি দিন'}
      </Button>
      {message || hint ? (
        <p
          id={messageId}
          aria-live="polite"
          className={cn('text-sm', message ? 'text-destructive' : 'text-muted-foreground')}
        >
          {message ?? hint}
        </p>
      ) : null}
    </div>
  );
}
