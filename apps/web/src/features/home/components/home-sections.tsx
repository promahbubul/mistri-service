import {
  ArrowRight,
  BadgeCheck,
  Check,
  HandCoins,
  IdCard,
  MapPin,
  MessageSquareWarning,
  ShieldCheck,
  Star,
  UserRoundCheck,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';

import { HeroSearch } from './hero-search';

/** Heading block used by every home section, so they all line up. */
export function SectionHeading({
  title,
  text,
  action,
}: {
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="flex max-w-2xl flex-col gap-2">
        <h2 className="text-2xl leading-snug font-bold tracking-tight text-balance sm:text-3xl">
          {title}
        </h2>
        {text ? <p className="text-base text-muted-foreground sm:text-lg">{text}</p> : null}
      </div>
      {action}
    </div>
  );
}

const HERO_FACTS = ['বুকিং দিতে টাকা লাগে না', 'কাজ দেখে তারপর টাকা', 'আসল গ্রাহকের রেটিং'];

/** How a worker gets on the list: the part a customer has to trust before letting one in. */
const VETTING: readonly { icon: LucideIcon; title: string; text: string }[] = [
  { icon: IdCard, title: 'NID দিয়ে পরিচয় যাচাই', text: 'আবেদনের সাথে জাতীয় পরিচয়পত্র নেওয়া হয়।' },
  {
    icon: BadgeCheck,
    title: 'কাজ আর এলাকার তথ্য',
    text: 'কোন কাজ জানেন, কত বছরের অভিজ্ঞতা, কোন এলাকায় যান।',
  },
  {
    icon: UserRoundCheck,
    title: 'অফিসের অনুমোদন',
    text: 'আমরা দেখে অনুমোদন দিলে তবেই তালিকায় আসেন, পান মিস্ত্রী আইডি।',
  },
  {
    icon: Star,
    title: 'প্রতি কাজের পরে রেটিং',
    text: 'শুধু যিনি কাজ করিয়েছেন, তিনিই রেটিং দিতে পারেন।',
  },
];

export function Hero() {
  return (
    <section className="border-b bg-surface">
      <div className="container-page grid items-center gap-12 py-12 sm:py-16 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16 lg:py-20 2xl:py-28">
        <div className="flex flex-col gap-6">
          <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
            <MapPin className="size-4 text-primary" aria-hidden />
            ফুলবাড়ীয়া উপজেলা, ময়মনসিংহ
          </p>
          <h1 className="text-4xl leading-tight font-bold tracking-tight text-balance sm:text-5xl sm:leading-tight xl:text-[3.5rem] xl:leading-[1.15]">
            ঘরের যেকোনো কাজে যাচাই করা মিস্ত্রী
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground">
            ইলেকট্রিক, প্লাম্বিং, রাজমিস্ত্রী, রং থেকে শুরু করে ঘরের নানা কাজ। কী কাজ আর কোথায় বেছে নিন,
            আপনার এলাকার মিস্ত্রীদের রেটিং দেখে বুক করুন।
          </p>
          <HeroSearch />
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {HERO_FACTS.map((fact) => (
              <li key={fact} className="flex items-center gap-1.5 font-medium">
                <Check className="size-4 text-primary" aria-hidden />
                {fact}
              </li>
            ))}
          </ul>
        </div>

        <aside
          aria-labelledby="vetting-title"
          className="rounded-lg border bg-background p-6 sm:p-8"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <h2 id="vetting-title" className="text-lg font-semibold">
              প্রত্যেক মিস্ত্রী যেভাবে যাচাই হন
            </h2>
          </div>
          <ol className="mt-6 flex flex-col">
            {VETTING.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="relative flex gap-4 pb-6 last:pb-0">
                {i < VETTING.length - 1 ? (
                  <span
                    aria-hidden
                    className="absolute top-10 bottom-1 left-[1.1875rem] w-px bg-border"
                  />
                ) : null}
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full border bg-card text-primary">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="flex flex-col gap-0.5 pt-1.5">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="text-sm text-muted-foreground">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </section>
  );
}

const STEPS: readonly { title: string; text: string }[] = [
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

const STEP_NUMBERS = ['০১', '০২', '০৩', '০৪'];

export function HowItWorks() {
  return (
    <section className="border-y bg-surface">
      <div className="container-page flex flex-col gap-10 py-16 sm:py-20">
        <SectionHeading
          title="কীভাবে কাজ করে"
          text="বুকিং থেকে টাকা দেওয়া পর্যন্ত চারটা ধাপ। কোনো লুকানো খরচ নেই।"
          action={
            <Button asChild variant="outline" className="h-11 px-5 text-base">
              <Link href="/book">
                বুকিং দিন
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </Button>
          }
        />
        <ol className="grid gap-x-8 gap-y-10 sm:grid-cols-2 xl:grid-cols-4">
          {STEPS.map(({ title, text }, i) => (
            <li
              key={title}
              className="flex flex-col gap-3 border-t-2 border-border pt-5 first:border-primary"
            >
              <span className="text-sm font-semibold text-primary">ধাপ {STEP_NUMBERS[i]}</span>
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const PROMISES: readonly { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: HandCoins,
    title: 'আগাম টাকা লাগে না',
    text: 'কাজ শেষে বিল দেখে মিস্ত্রীকে সরাসরি টাকা দেবেন। বুকিং দিতে কোনো টাকা লাগে না।',
  },
  {
    icon: Star,
    title: 'আসল গ্রাহকের রেটিং',
    text: 'শুধু কাজ করানোর পরেই রেটিং দেওয়া যায়, তাই রেটিং দেখে ভরসা করে বাছতে পারেন।',
  },
  {
    icon: BadgeCheck,
    title: 'ছবিতে কাজের প্রমাণ',
    text: 'কাজের আগের আর পরের ছবি বুকিংয়ে থেকে যায়, পরে দরকার হলে দেখা যায়।',
  },
  {
    icon: MessageSquareWarning,
    title: 'সমস্যা হলে আমরা আছি',
    text: 'কাজ ঠিক না হলে অভিযোগ করুন। আমরা দুই পক্ষের সাথে কথা বলে মীমাংসা করি।',
  },
];

export function WhyUs() {
  return (
    <section className="container-page grid items-start gap-10 py-16 sm:py-20 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
      <SectionHeading
        title="আপনার কাজ, আমাদের দায়িত্ব"
        text="মিস্ত্রী বাছা থেকে কাজ শেষ হওয়া পর্যন্ত প্রতিটা ধাপ আমরা দেখি।"
      />
      <ul className="grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2">
        {PROMISES.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex flex-col gap-3 bg-card p-6">
            <Icon className="size-6 text-primary" aria-hidden />
            <h3 className="text-lg font-semibold">{title}</h3>
            <p className="text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

const WORKER_BENEFITS = [
  'ঘরে বসেই নতুন কাজের খবর পান',
  'যেদিন ব্যস্ত, অফলাইন থাকুন',
  'কাজের টাকা গ্রাহকের কাছ থেকে সরাসরি হাতে পান',
  'ভালো কাজের রেটিং জমে, তাতে আরও কাজ আসে',
];

/** /become-worker sends a signed-out visitor to login first, which also links to register. */
export function JoinAsWorker() {
  return (
    <section className="bg-brand-deep text-brand-deep-foreground">
      <div className="container-page grid items-center gap-10 py-14 sm:py-16 lg:grid-cols-2 lg:gap-16">
        <div className="flex flex-col items-start gap-4">
          <h2 className="text-3xl leading-snug font-bold tracking-tight">আপনি কি মিস্ত্রী?</h2>
          <p className="max-w-xl text-lg opacity-85">
            আবেদনে NID, কাজের বিভাগ আর কোন এলাকায় কাজ করেন জানাতে হবে। যাচাই শেষে মিস্ত্রী আইডি পাবেন।
            কাজ শেষ হলে বিলের একটা অংশ কমিশন হিসেবে দিতে হয়।
          </p>
          <Button asChild variant="action" className="mt-2 h-12 px-6 text-base font-semibold">
            <Link href="/become-worker">
              মিস্ত্রী হিসেবে যোগ দিন
              <ArrowRight className="size-5" aria-hidden />
            </Link>
          </Button>
        </div>
        <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {WORKER_BENEFITS.map((benefit) => (
            <li key={benefit} className="flex gap-3 border-t border-white/15 pt-4">
              <Check className="mt-0.5 size-5 shrink-0 text-highlight" aria-hidden />
              <span className="text-base">{benefit}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
