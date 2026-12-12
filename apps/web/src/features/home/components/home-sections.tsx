import { toBanglaDigits } from '@mistri/shared';
import {
  BadgeCheck,
  CircleCheck,
  HandCoins,
  MessageSquareWarning,
  Star,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function Hero() {
  return (
    <section className="border-b bg-card">
      <div className="mx-auto flex w-full max-w-5xl flex-col items-start gap-5 px-4 py-12 sm:py-20">
        <Badge variant="secondary" className="h-7 px-3 text-sm">
          <BadgeCheck aria-hidden />
          NID দিয়ে যাচাই করা মিস্ত্রী
        </Badge>
        <h1 className="text-3xl leading-snug font-bold sm:text-5xl sm:leading-snug">
          দরকারি কাজের জন্য
          <br />
          বিশ্বস্ত মিস্ত্রী, ঘরে বসেই
        </h1>
        <p className="max-w-prose text-lg text-muted-foreground">
          ফ্যান নষ্ট, পাইপ ফুটো, দেয়ালে রং দরকার? ফুলবাড়িয়ার ভেতরেই মিস্ত্রী বুক করুন, কাজ দেখে টাকা দিন।
        </p>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Button asChild variant="action" size="lg" className="h-12 px-6 text-base">
            <Link href="/book">বুকিং দিন</Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="h-12 px-6 text-base">
            <Link href="/workers">মিস্ত্রী খুঁজুন</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

const STEPS = [
  {
    title: 'কাজের কথা জানান',
    text: 'কী কাজ, কোথায়, কবে আর কয়টায় দরকার লিখুন। চাইলে ছবি দিন, পছন্দের মিস্ত্রীও বাছুন।',
  },
  {
    title: 'আমরা মিস্ত্রী ঠিক করি',
    text: 'ওই সময়ে ফাঁকা আছেন এমন যাচাই করা মিস্ত্রীকে কাজটা দিই। তিনি কাজটা নিলে তাঁর ফোন নম্বর পাবেন।',
  },
  {
    title: 'মিস্ত্রী এসে কাজ করেন',
    text: 'কাজের আগে আর পরে ছবি তোলা থাকে, শেষে মোট বিল জানানো হয়।',
  },
  {
    title: 'দেখে টাকা দিন',
    text: 'সব ঠিক থাকলে নিশ্চিত করুন আর মিস্ত্রীকে সরাসরি নগদে বা মোবাইল ব্যাংকিংয়ে টাকা দিন।',
  },
];

export function HowItWorks() {
  return (
    <section className="border-y bg-card">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-10">
        <h2 className="text-2xl font-bold">কীভাবে কাজ করে</h2>
        <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ title, text }, i) => (
            <li key={title} className="flex gap-3 lg:flex-col">
              <span
                aria-hidden
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground"
              >
                {toBanglaDigits(i + 1)}
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const PROMISES: readonly { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: BadgeCheck,
    title: 'পরিচয় যাচাই করা',
    text: 'প্রত্যেক মিস্ত্রীর NID আর তথ্য আমরা নিজেরা দেখে তারপর অনুমোদন দিই।',
  },
  {
    icon: Star,
    title: 'আসল গ্রাহকের রেটিং',
    text: 'শুধু কাজ করানোর পরেই রেটিং দেওয়া যায়, তাই রেটিং দেখে ভরসা করে বাছতে পারেন।',
  },
  {
    icon: HandCoins,
    title: 'আগাম টাকা লাগে না',
    text: 'কাজ শেষে বিল দেখে মিস্ত্রীকে সরাসরি টাকা দেবেন। বুকিং দিতে কোনো টাকা লাগে না।',
  },
  {
    icon: MessageSquareWarning,
    title: 'সমস্যা হলে আমরা আছি',
    text: 'কাজ ঠিক না হলে অভিযোগ করুন। আমরা দুই পক্ষের সাথে কথা বলে মীমাংসা করি।',
  },
];

export function WhyUs() {
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-10">
      <h2 className="text-2xl font-bold">কেন মিস্ত্রী ২৪/৭</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {PROMISES.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-4 rounded-xl border bg-card p-5">
            <Icon className="size-7 shrink-0 text-primary" aria-hidden />
            <div className="flex flex-col gap-1">
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

const WORKER_BENEFITS = [
  'ঘরে বসেই নতুন কাজের খবর পান',
  'যেদিন ব্যস্ত, অফলাইন থাকুন; কাজ না পারলে কারণ জানিয়ে ফিরিয়ে দিন',
  'কাজের টাকা গ্রাহকের কাছ থেকে সরাসরি হাতে পান',
  'ভালো কাজের রেটিং জমে, তাতে আরও কাজ আসে',
];

/** /become-worker sends a signed-out visitor to login first, which also links to register. */
export function JoinAsWorker() {
  return (
    <section className="bg-primary text-primary-foreground">
      <div className="mx-auto grid w-full max-w-5xl items-center gap-6 px-4 py-12 md:grid-cols-2">
        <div className="flex flex-col items-start gap-4">
          <h2 className="text-2xl font-bold sm:text-3xl">আপনি কি মিস্ত্রী?</h2>
          <p>
            আমাদের সাথে যোগ দিন। আবেদনে NID, কাজের বিভাগ আর কোন এলাকায় কাজ করেন জানাতে হবে। যাচাই
            শেষে মিস্ত্রী আইডি পাবেন। কাজ শেষ হলে বিলের একটা অংশ কমিশন হিসেবে দিতে হয়।
          </p>
          <Button asChild variant="action" size="lg" className="h-12 px-6 text-base">
            <Link href="/become-worker">মিস্ত্রী হিসেবে যোগ দিন</Link>
          </Button>
        </div>
        <ul className="flex flex-col gap-3">
          {WORKER_BENEFITS.map((benefit) => (
            <li key={benefit} className="flex gap-2.5">
              <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
              {benefit}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
