'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  canReview,
  createReviewBodySchema,
  REVIEW_COMMENT_MAX_LENGTH,
  type Booking,
  type CreateReviewBody,
  type CreateReviewData,
} from '@mistri/shared';
import { Star } from 'lucide-react';
import { useState } from 'react';
import { useController, useForm, type Control } from 'react-hook-form';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { applyApiError } from '@/features/auth/errors';
import { Stars } from '@/features/worker-search/components/stars';
import { toBanglaDigits } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useCreateReview, useGivenReview } from '../hooks';

const RATING_WORDS = ['খুব খারাপ', 'খারাপ', 'মোটামুটি', 'ভালো', 'খুব ভালো'] as const;

/** The customer rates the worker of a finished job; nothing once the time for it is over. */
export function ReviewCard({ booking }: { booking: Booking }) {
  const [openedAt] = useState(() => new Date());
  const given = useGivenReview(booking.id);
  if (!booking.worker || !canReview(booking, openedAt)) return null;
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        {given ? (
          <>
            <h2 className="text-lg font-semibold">আপনার রেটিং</h2>
            {given === 'ALREADY_GIVEN' ? (
              <p>এই কাজের রেটিং আপনি আগেই দিয়েছেন। ধন্যবাদ।</p>
            ) : (
              <>
                <Stars rating={given.rating} />
                {given.comment ? (
                  <p className="break-words whitespace-pre-line">{given.comment}</p>
                ) : null}
                <p className="text-muted-foreground">রেটিং দেওয়ার জন্য ধন্যবাদ।</p>
              </>
            )}
          </>
        ) : (
          <>
            <h2 className="text-lg font-semibold">কাজ কেমন হলো?</h2>
            <p className="text-muted-foreground">
              {booking.worker.name ?? 'মিস্ত্রী'}-কে রেটিং দিন। অন্য গ্রাহকরা আপনার নামের প্রথম অংশ,
              রেটিং আর মন্তব্য দেখবেন।
            </p>
            <ReviewForm bookingId={booking.id} />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ReviewForm({ bookingId }: { bookingId: string }) {
  const create = useCreateReview(bookingId);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateReviewBody, unknown, CreateReviewData>({
    resolver: zodResolver(createReviewBodySchema),
    // 0 = no star chosen yet, which the schema refuses.
    defaultValues: { rating: 0, comment: '' },
  });

  const submit = handleSubmit((values) => {
    setFormError(null);
    create.mutate(values, {
      onSuccess: () => toast.success('রেটিং দেওয়া হয়েছে'),
      onError: (error) => setFormError(applyApiError(error, ['rating', 'comment'], setError)),
    });
  });

  const commentError = errors.comment?.message;
  return (
    <form noValidate className="flex flex-col gap-3" onSubmit={(event) => void submit(event)}>
      <StarField control={control} />
      <FormField id="comment" label="মন্তব্য (ইচ্ছা হলে)" error={commentError}>
        <Textarea
          id="comment"
          rows={3}
          maxLength={REVIEW_COMMENT_MAX_LENGTH}
          aria-invalid={Boolean(commentError)}
          aria-describedby={describedBy('comment', commentError)}
          {...register('comment')}
        />
      </FormField>
      <FormError message={formError} />
      <Button
        type="submit"
        variant="action"
        className="h-11 w-full px-5 sm:w-fit"
        disabled={create.isPending}
      >
        {create.isPending ? 'পাঠানো হচ্ছে…' : 'রেটিং দিন'}
      </Button>
    </form>
  );
}

/** Five radio buttons that look like stars, so the keyboard and screen readers work as usual. */
function StarField({ control }: { control: Control<CreateReviewBody, unknown, CreateReviewData> }) {
  const { field, fieldState } = useController({ control, name: 'rating' });
  const error = fieldState.error?.message;
  return (
    <fieldset className="flex flex-col gap-1" aria-describedby={describedBy('rating', error)}>
      <legend className="sr-only">কত তারা দেবেন</legend>
      <div className="flex flex-wrap items-center gap-x-3">
        <div className="-ml-1.5 flex">
          {RATING_WORDS.map((word, index) => {
            const value = index + 1;
            return (
              <label
                key={word}
                className="flex size-11 cursor-pointer items-center justify-center rounded-lg has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
              >
                <input
                  type="radio"
                  className="sr-only"
                  name={field.name}
                  ref={index === 0 ? field.ref : undefined}
                  checked={field.value === value}
                  onChange={() => field.onChange(value)}
                  onBlur={field.onBlur}
                  aria-label={`${toBanglaDigits(value)} তারা, ${word}`}
                />
                <Star
                  aria-hidden
                  className={cn('size-8 text-action', value <= field.value && 'fill-action')}
                />
              </label>
            );
          })}
        </div>
        <span aria-hidden className="font-medium">
          {RATING_WORDS[field.value - 1]}
        </span>
      </div>
      {error ? (
        <p id="rating-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
