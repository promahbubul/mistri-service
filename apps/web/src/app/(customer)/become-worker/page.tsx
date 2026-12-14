import type { Metadata } from 'next';
import Image from 'next/image';

import { BecomeWorkerView } from '@/features/worker-apply/components/become-worker-view';

import bannerImage from '../../../../public/images/pages/become-worker.webp';

export const metadata: Metadata = { title: 'মিস্ত্রী হিসেবে যোগ দিন' };

export default function BecomeWorkerPage() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <div className="relative overflow-hidden rounded-lg">
        <Image
          src={bannerImage}
          alt=""
          priority
          placeholder="blur"
          sizes="(min-width: 768px) 768px, 100vw"
          className="aspect-[2/1] w-full object-cover sm:aspect-[3/1]"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-linear-to-r from-brand-deep/85 via-brand-deep/40 to-transparent"
        />
        <h1 className="absolute bottom-4 left-4 max-w-[60%] text-2xl leading-snug font-bold text-white sm:bottom-6 sm:left-6 sm:text-3xl">
          মিস্ত্রী হিসেবে যোগ দিন
        </h1>
      </div>
      <BecomeWorkerView />
    </section>
  );
}
