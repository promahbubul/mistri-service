import Image from 'next/image';

import { Button } from '@/components/ui/button';

import errorImage from '../../../public/images/empty/error.png';

/** What a screen or list shows when loading failed. */
export function ErrorState({
  message = 'তথ্য আনা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।',
  onRetry,
  retrying = false,
}: {
  message?: string;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <Image
        src={errorImage}
        alt=""
        loading="eager"
        sizes="160px"
        className="h-auto w-36 sm:w-40"
      />
      <p className="font-semibold">কিছু একটা সমস্যা হয়েছে</p>
      <p className="max-w-sm text-sm text-muted-foreground">{message}</p>
      {onRetry ? (
        <Button variant="outline" className="mt-2" onClick={onRetry} disabled={retrying}>
          {retrying ? 'চেষ্টা হচ্ছে…' : 'আবার চেষ্টা করুন'}
        </Button>
      ) : null}
    </div>
  );
}
