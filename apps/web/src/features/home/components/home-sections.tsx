import { toBanglaDigits } from '@/contracts';
import {
  ArrowRight,
  BadgeCheck,
  CalendarCheck,
  Camera,
  CircleCheck,
  HandCoins,
  MapPin,
  MessageSquareWarning,
  PhoneCall,
  Star,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';

/** Heading block used by every home section, so they all line up. */
export function SectionHeading({
  eyebrow,
  title,
  text,
  action,
}: {
  eyebrow?: string;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex max-w-2xl flex-col gap-2">
        {eyebrow ? (
          <span className="text-sm font-semibold tracking-wide text-primary">{eyebrow}</span>
        ) : null}
        <h2 className="text-2xl leading-snug font-bold text-balance sm:text-3xl lg:text-4xl">
          {title}
        </h2>
        {text ? <p className="text-base text-muted-foreground sm:text-lg">{text}</p> : null}
      </div>
      {action}
    </div>
  );
}

const HERO_POINTS: readonly { icon: LucideIcon; text: string }[] = [
  { icon: BadgeCheck, text: 'যাচাইকৃত ও দক্ষ মিস্ত্রী' },
  { icon: MapPin, text: 'এলাকাভিত্তিক সার্ভিস' },
  { icon: CalendarCheck, text: 'অনলাইনে কাজের রিকোয়েস্ট' },
  { icon: PhoneCall, text: 'কাজ নিলে সরাসরি ফোন' },
  { icon: Star, text: 'কাজ শেষে রিভিউ' },
];

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden border-b">
      <div aria-hidden className="absolute inset-0 -z-10 bg-glow" />
      <div className="container-page grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1.15fr_1fr] lg:gap-14 lg:py-24 2xl:py-32">
        <div className="flex flex-col items-start gap-6">
          <span className="inline-flex items-center gap-2 rounded-full border bg-card/70 px-3.5 py-1.5 text-sm font-medium shadow-soft backdrop-blur">
            <span className="size-2 rounded-full bg-leaf" aria-hidden />
            ফুলবাড়ীয়া, ময়মনসিংহ
          </span>
          <h1 className="text-4xl leading-tight font-bold text-balance sm:text-5xl sm:leading-tight xl:text-6xl xl:leading-tight">
            আপনার এলাকার যেকোনো কাজে <span className="text-gradient">দক্ষ মিস্ত্রী</span>, সহজেই
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground sm:text-xl">
            ফ্যান নষ্ট, পাইপ ফুটো, দেয়ালে রং দরকার? যাচাই করা মিস্ত্রী বুক করুন, কাজ দেখে তারপর টাকা দিন।
          </p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Button
              asChild
              variant="action"
              className="h-12 rounded-full bg-action-gradient px-7 text-base font-semibold shadow-soft"
            >
              <Link href="/book">
                বুকিং দিন
                <ArrowRight className="size-5" aria-hidden />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-12 rounded-full bg-card/70 px-7 text-base font-semibold backdrop-blur"
            >
              <Link href="/workers">মিস্ত্রী খুঁজুন</Link>
            </Button>
          </div>
        </div>

        <div className="relative">
          <div
            aria-hidden
            className="absolute -inset-4 -z-10 rounded-[2rem] bg-brand-gradient opacity-20 blur-2xl"
          />
          <div className="rounded-3xl bg-brand-gradient p-6 text-primary-foreground shadow-soft sm:p-8 dark:text-white">
            <p className="text-sm font-medium opacity-90">আপনার কাজ, আমাদের দায়িত্ব</p>
            <p className="mt-1 text-2xl font-bold sm:text-3xl">কেন আমাদের বেছে নেবেন</p>
            <ul className="mt-6 flex flex-col gap-3">
              {HERO_POINTS.map(({ icon: Icon, text }) => (
                <li
                  key={text}
                  className="flex items-center gap-3 rounded-2xl bg-white/12 px-4 py-3 ring-1 ring-white/15 backdrop-blur-sm"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-primary">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="text-base font-medium sm:text-lg">{text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

const STEPS: readonly { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: CalendarCheck,
    title: 'কাজের কথা জানান',
    text: 'কী কাজ, কোথায়, কবে আর কয়টায় দরকার লিখুন। চাইলে ছবি দিন, পছন্দের মিস্ত্রীও বাছুন।',
  },
  {
    icon: BadgeCheck,
    title: 'আমরা মিস্ত্রী ঠিক করি',
    text: 'ওই সময়ে ফাঁকা আছেন এমন যাচাই করা মিস্ত্রীকে কাজটা দিই। তিনি কাজটা নিলে তাঁর ফোন নম্বর পাবেন।',
  },
  {
    icon: Camera,
    title: 'মিস্ত্রী এসে কাজ করেন',
    text: 'কাজের আগে আর পরে ছবি তোলা থাকে, শেষে মোট বিল জানানো হয়।',
  },
  {
    icon: HandCoins,
    title: 'দেখে টাকা দিন',
    text: 'সব ঠিক থাকলে নিশ্চিত করুন আর মিস্ত্রীকে সরাসরি নগদে বা মোবাইল ব্যাংকিংয়ে টাকা দিন।',
  },
];

export function HowItWorks() {
  return (
    <section className="border-y bg-surface">
      <div className="container-page flex flex-col gap-10 py-16 sm:py-20">
        <SectionHeading
          eyebrow="মাত্র চার ধাপে"
          title="কীভাবে কাজ করে"
          text="বুকিং থেকে টাকা দেওয়া পর্যন্ত সব কিছু পরিষ্কার, কোনো লুকানো খরচ নেই।"
        />
        <ol className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li
              key={title}
              className="group relative flex flex-col gap-4 rounded-2xl border bg-card p-6 shadow-soft transition-transform duration-300 hover:-translate-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
                  <Icon className="size-6" aria-hidden />
                </span>
                <span
                  aria-hidden
                  className="text-4xl font-bold text-muted-foreground/25 transition-colors group-hover:text-primary/30"
                >
                  {toBanglaDigits(i + 1)}
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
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
    <section className="container-page flex flex-col gap-10 py-16 sm:py-20">
      <SectionHeading eyebrow="ভরসার জায়গা" title="কেন মিস্ত্রী ২৪/৭" />
      <ul className="grid gap-5 sm:grid-cols-2">
        {PROMISES.map(({ icon: Icon, title, text }) => (
          <li
            key={title}
            className="flex gap-5 rounded-2xl border bg-card p-6 shadow-soft transition-colors hover:border-primary/40"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-gradient text-white">
              <Icon className="size-6" aria-hidden />
            </span>
            <div className="flex flex-col gap-1.5">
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
    <section className="container-page pb-16 sm:pb-20">
      <div className="relative isolate overflow-hidden rounded-3xl bg-brand-gradient px-6 py-10 text-white shadow-soft sm:px-10 sm:py-14 lg:px-14">
        <div
          aria-hidden
          className="absolute -top-24 -right-24 -z-10 size-72 rounded-full bg-highlight/25 blur-3xl"
        />
        <div
          aria-hidden
          className="absolute -bottom-28 -left-20 -z-10 size-72 rounded-full bg-action/25 blur-3xl"
        />
        <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
          <div className="flex flex-col items-start gap-4">
            <h2 className="text-3xl leading-snug font-bold sm:text-4xl">আপনি কি মিস্ত্রী?</h2>
            <p className="text-lg text-white/90">
              আমাদের সাথে যোগ দিন। আবেদনে NID, কাজের বিভাগ আর কোন এলাকায় কাজ করেন জানাতে হবে। যাচাই
              শেষে মিস্ত্রী আইডি পাবেন। কাজ শেষ হলে বিলের একটা অংশ কমিশন হিসেবে দিতে হয়।
            </p>
            <Button
              asChild
              variant="action"
              className="h-12 rounded-full bg-action-gradient px-7 text-base font-semibold"
            >
              <Link href="/become-worker">
                মিস্ত্রী হিসেবে যোগ দিন
                <ArrowRight className="size-5" aria-hidden />
              </Link>
            </Button>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {WORKER_BENEFITS.map((benefit) => (
              <li
                key={benefit}
                className="flex gap-3 rounded-2xl bg-white/12 p-4 ring-1 ring-white/15 backdrop-blur-sm"
              >
                <CircleCheck className="mt-0.5 size-5 shrink-0 text-highlight" aria-hidden />
                <span className="text-base">{benefit}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
