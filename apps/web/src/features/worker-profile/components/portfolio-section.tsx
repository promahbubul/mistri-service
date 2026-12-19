'use client';

import {
  PORTFOLIO_CAPTION_MAX_LENGTH,
  PORTFOLIO_MAX_ITEMS,
  toBanglaDigits,
  type PortfolioItem,
} from '@/contracts';
import { Images, Plus, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { toApiError } from '@/lib/api-error';

import { useAddPortfolioItem, useDeletePortfolioItem } from '../hooks';

const LIMIT_MESSAGE = `সর্বোচ্চ ${toBanglaDigits(PORTFOLIO_MAX_ITEMS)}টা ছবি বা ভিডিও রাখা যায়। নতুন দিতে আগে একটা মুছুন।`;
const CAPTION_TOO_LONG = `${toBanglaDigits(PORTFOLIO_CAPTION_MAX_LENGTH)} অক্ষরের বেশি লেখা যাবে না`;

function Media({ url, video, label }: { url: string; video: boolean; label: string }) {
  return video ? (
    <video
      src={url}
      controls
      preload="metadata"
      aria-label={label}
      className="aspect-square w-full rounded-lg bg-foreground object-cover"
    />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element -- Cloudinary CDN URL (or a local preview)
    <img src={url} alt={label} className="aspect-square w-full rounded-lg bg-muted object-cover" />
  );
}

/** One photo or video; the bin asks once more before deleting. */
function Tile({ item, workerId }: { item: PortfolioItem; workerId?: string }) {
  const remove = useDeletePortfolioItem(workerId);
  const [confirming, setConfirming] = useState(false);
  const label = item.caption ?? (item.mediaType === 'VIDEO' ? 'কাজের ভিডিও' : 'কাজের ছবি');

  return (
    <li className="relative flex flex-col gap-1.5">
      <Media url={item.url} video={item.mediaType === 'VIDEO'} label={label} />
      {item.caption ? <p className="line-clamp-2 text-sm">{item.caption}</p> : null}
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-destructive">মুছে ফেলবেন?</span>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => remove.mutate(item.id, { onSettled: () => setConfirming(false) })}
          >
            হ্যাঁ, মুছুন
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setConfirming(false)}>
            না
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={`${label} মুছুন`}
          className="absolute top-1.5 right-1.5 bg-card"
          onClick={() => setConfirming(true)}
        >
          <Trash2 className="text-destructive" aria-hidden />
        </Button>
      )}
      {remove.isError ? (
        <p className="text-sm text-destructive">{toApiError(remove.error).message}</p>
      ) : null}
    </li>
  );
}

/**
 * "কাজের ছবি ও ভিডিও": what customers see on the profile, up to PORTFOLIO_MAX_ITEMS. The worker's
 * own, or with `workerId` the one the staff opened.
 */
export function PortfolioSection({
  items,
  workerId,
}: {
  items: PortfolioItem[];
  workerId?: string;
}) {
  const add = useAddPortfolioItem(workerId);
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<{ file: File; url: string } | null>(null);
  const [caption, setCaption] = useState('');
  const full = items.length >= PORTFOLIO_MAX_ITEMS;
  const captionError = caption.length > PORTFOLIO_CAPTION_MAX_LENGTH ? CAPTION_TOO_LONG : undefined;

  // The draft preview is a blob: URL; free it when the draft goes away.
  useEffect(() => (draft ? () => URL.revokeObjectURL(draft.url) : undefined), [draft]);

  const cancel = () => {
    setDraft(null);
    setCaption('');
    add.reset();
  };

  const addError = !add.error
    ? null
    : toApiError(add.error).code === 'PORTFOLIO_LIMIT_REACHED'
      ? LIMIT_MESSAGE
      : toApiError(add.error).message;

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Images className="size-5 text-primary" aria-hidden />
          <h2 className="flex-1 text-lg font-semibold">কাজের ছবি ও ভিডিও</h2>
          <span className="text-sm text-muted-foreground">
            {toBanglaDigits(items.length)}/{toBanglaDigits(PORTFOLIO_MAX_ITEMS)}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          আগের কাজের ভালো ছবি দিলে গ্রাহক সহজে ভরসা পান। ভিডিও mp4, ৫০ MB পর্যন্ত।
        </p>

        {items.length > 0 ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {items.map((item) => (
              <Tile key={item.id} item={item} workerId={workerId} />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">এখনো কোনো ছবি নেই।</p>
        )}

        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4"
          className="sr-only"
          aria-label="কাজের ছবি বা ভিডিও বাছুন"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            add.reset();
            setDraft({ file, url: URL.createObjectURL(file) });
          }}
        />

        {draft ? (
          <form
            className="flex flex-col gap-3 rounded-lg border p-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (captionError) return;
              add.mutate({ file: draft.file, caption }, { onSuccess: cancel });
            }}
          >
            <p className="font-medium">
              নতুন {draft.file.type.startsWith('video/') ? 'ভিডিও' : 'ছবি'}
            </p>
            <div className="w-40">
              <Media
                url={draft.url}
                video={draft.file.type.startsWith('video/')}
                label="বাছাই করা ফাইল"
              />
            </div>
            <FormField id="caption" label="ক্যাপশন (ইচ্ছা হলে)" error={captionError}>
              <Input
                id="caption"
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
                placeholder="যেমন: বাসার নতুন ওয়্যারিং"
                className="h-11"
                aria-invalid={Boolean(captionError)}
                aria-describedby={describedBy('caption', captionError)}
              />
            </FormField>
            {addError ? (
              <p role="alert" className="text-sm text-destructive">
                {addError}
              </p>
            ) : null}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-10"
                disabled={add.isPending}
                onClick={cancel}
              >
                বাতিল
              </Button>
              <Button type="submit" className="h-10" disabled={add.isPending}>
                {add.isPending ? 'আপলোড হচ্ছে…' : 'যোগ করুন'}
              </Button>
            </div>
          </form>
        ) : full ? (
          <p className="text-sm text-muted-foreground">{LIMIT_MESSAGE}</p>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="h-10 w-fit"
            onClick={() => inputRef.current?.click()}
          >
            <Plus aria-hidden />
            ছবি বা ভিডিও যোগ করুন
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
