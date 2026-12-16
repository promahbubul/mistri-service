'use client';

import { ImagePlus, Trash2 } from 'lucide-react';
import { useId, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { useUploadPhoto } from '@/features/worker-apply/hooks';
import { toApiError } from '@/lib/api-error';

export interface SkillPicture {
  key: string;
  url: string;
}

/** The category's picture (SKILL upload). Without one, the site shows the icon. */
export function SkillPictureField({
  value,
  onChange,
  onUploading,
  error,
}: {
  value: SkillPicture | null;
  onChange: (picture: SkillPicture | null) => void;
  /** The form must not be sent while the picture is on its way. */
  onUploading: (uploading: boolean) => void;
  error?: string;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useUploadPhoto('SKILL');
  const message = upload.error ? toApiError(upload.error).message : error;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    onUploading(true);
    try {
      const photo = await upload.mutateAsync(file);
      onChange({ key: photo.key, url: photo.previewUrl });
    } catch {
      // The message is in upload.error; the old picture stays.
    } finally {
      onUploading(false);
    }
  };

  return (
    <div role="group" aria-labelledby={`${id}-label`} className="flex flex-col gap-1.5">
      <p id={`${id}-label`} className="text-sm font-medium">
        ছবি (ঐচ্ছিক)
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex aspect-[4/3] w-36 items-center justify-center overflow-hidden rounded-lg border bg-muted text-muted-foreground">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element -- Cloudinary or a local preview
            <img src={value.url} alt="বিভাগের ছবি" className="size-full object-cover" />
          ) : (
            <ImagePlus className="size-8" aria-hidden />
          )}
        </span>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 px-4"
            disabled={upload.isPending}
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus aria-hidden />
            {upload.isPending ? 'আপলোড হচ্ছে…' : value ? 'ছবি বদলান' : 'ছবি দিন'}
          </Button>
          {value ? (
            <Button
              type="button"
              variant="outline"
              className="h-11 px-4"
              disabled={upload.isPending}
              onClick={() => onChange(null)}
            >
              <Trash2 aria-hidden />
              ছবি সরান
            </Button>
          ) : null}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            void pick(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>
      <p className={message ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
        {message ?? 'চওড়া ছবি ভালো দেখায় (৪:৩)। না দিলে আইকন দেখাবে।'}
      </p>
    </div>
  );
}
