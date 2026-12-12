'use client';

import { PRODUCT_IMAGES_MAX, toBanglaDigits } from '@mistri/shared';
import { ArrowLeft, ImagePlus, Trash2 } from 'lucide-react';
import { useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ProductImage } from '@/features/shop/components/product-image';
import { useUploadPhoto } from '@/features/worker-apply/hooks';
import { toApiError } from '@/lib/api-error';
import type { UploadedPhoto } from '@/lib/upload';

import { moveForward } from '../schemas';

/** Up to five pictures; the first is the one on the product card. */
export function ImagesField({
  images,
  error,
  onAdd,
  onChange,
  onUploading,
}: {
  images: UploadedPhoto[];
  error?: string;
  /** Apart from onChange: a picture arrives later, when `images` may have changed. */
  onAdd: (image: UploadedPhoto) => void;
  onChange: (images: UploadedPhoto[]) => void;
  /** The form must not be sent while a picture is on its way. */
  onUploading: (uploading: boolean) => void;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useUploadPhoto('PRODUCT');
  const [uploading, setUploading] = useState(false);
  const free = PRODUCT_IMAGES_MAX - images.length;
  const message = upload.error ? toApiError(upload.error).message : error;

  const add = async (files: File[]) => {
    setUploading(true);
    onUploading(true);
    try {
      for (const file of files) onAdd(await upload.mutateAsync(file));
    } catch {
      // The message is in upload.error; the pictures before this one are kept.
    } finally {
      setUploading(false);
      onUploading(false);
    }
  };

  return (
    <div role="group" aria-labelledby={`${id}-label`} className="flex flex-col gap-2">
      <p id={`${id}-label`} className="text-sm font-medium">
        ছবি ({toBanglaDigits(images.length)}/{toBanglaDigits(PRODUCT_IMAGES_MAX)})
      </p>
      {images.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {images.map((image, i) => {
            const name = `${toBanglaDigits(i + 1)} নম্বর ছবি`;
            return (
              <li key={image.key} className="flex flex-col gap-1.5">
                <ProductImage
                  src={image.previewUrl}
                  alt={name}
                  className="rounded-lg border"
                  lazy={false}
                />
                <div className="flex items-center gap-1.5">
                  {i === 0 ? (
                    <span className="flex-1 text-sm text-muted-foreground">প্রধান ছবি</span>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 flex-1"
                      aria-label={`${name} এক ঘর আগে আনুন`}
                      onClick={() => onChange(moveForward(images, i))}
                    >
                      <ArrowLeft aria-hidden />
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    className="size-10"
                    aria-label={`${name} বাদ দিন`}
                    onClick={() => onChange(images.filter((_, n) => n !== i))}
                  >
                    <Trash2 className="text-destructive" aria-hidden />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-label="পণ্যের ছবি বাছুন"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []).slice(0, free);
          event.target.value = '';
          if (files.length > 0) void add(files);
        }}
      />
      <Button
        type="button"
        variant="outline"
        className="h-11 w-fit px-4"
        disabled={uploading || free <= 0}
        onClick={() => inputRef.current?.click()}
      >
        <ImagePlus aria-hidden />
        {uploading ? 'আপলোড হচ্ছে…' : 'ছবি দিন'}
      </Button>
      <p
        aria-live="polite"
        className={message ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}
      >
        {message ??
          (free <= 0
            ? 'আর ছবি দেওয়া যাবে না। নতুন দিতে আগে একটা বাদ দিন।'
            : 'প্রথম ছবিটা শপের তালিকায় দেখা যায়।')}
      </p>
    </div>
  );
}
