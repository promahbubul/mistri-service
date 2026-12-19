'use client';

import type { AdminReview } from '@/contracts';
import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { toApiError } from '@/lib/api-error';

import { useHideReview } from '../hooks';

export function ReviewState({ review }: { review: AdminReview }) {
  return review.hiddenAt ? (
    <Badge variant="destructive">লুকানো</Badge>
  ) : (
    <Badge variant="secondary">দেখা যাচ্ছে</Badge>
  );
}

/** Showing again happens at once; hiding says first what it means. */
export function HideReviewButton({ review }: { review: AdminReview }) {
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = useHideReview();
  const hidden = review.hiddenAt !== null;

  const submit = () => {
    setProblem(null);
    save.mutate(
      { id: review.id, hidden: !hidden },
      {
        onSuccess: () => {
          setAsking(false);
          toast.success(hidden ? 'রিভিউ আবার দেখা যাবে' : 'রিভিউ লুকানো হয়েছে');
        },
        onError: (error) => {
          const { message } = toApiError(error);
          if (hidden) toast.error(message);
          else setProblem(message);
        },
      },
    );
  };

  return (
    <>
      <Button
        variant="outline"
        className="h-10 px-3"
        disabled={save.isPending}
        onClick={() => (hidden ? submit() : setAsking(true))}
      >
        {hidden ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
        {hidden ? 'আবার দেখান' : 'লুকান'}
      </Button>
      <FormDialog
        open={asking}
        onOpenChange={(next) => !next && !save.isPending && setAsking(false)}
        title="রিভিউ লুকাবেন?"
        description={`${review.worker.name ?? 'মিস্ত্রী'} · ${review.bookingNo}`}
      >
        <div className="flex flex-col gap-4">
          <p>
            মিস্ত্রীর পাতায় আর দেখা যাবে না, তাঁর গড় রেটিংয়েও ধরা হবে না। পরে চাইলে আবার দেখানো যাবে।
          </p>
          <FormError message={problem} />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="destructive"
              className="h-11 px-4"
              disabled={save.isPending}
              onClick={submit}
            >
              {save.isPending ? 'লুকানো হচ্ছে…' : 'হ্যাঁ, লুকান'}
            </Button>
            <Button
              variant="outline"
              className="h-11 px-4"
              autoFocus
              disabled={save.isPending}
              onClick={() => setAsking(false)}
            >
              থাক
            </Button>
          </div>
        </div>
      </FormDialog>
    </>
  );
}
