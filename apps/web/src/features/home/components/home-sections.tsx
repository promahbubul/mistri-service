import {
  ArrowRight,
  BadgeCheck,
  Check,
  HandCoins,
  MapPin,
  MessageSquareWarning,
  ShieldCheck,
  Star,
  type LucideIcon,
} from 'lucide-react';
import Image, { type StaticImageData } from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';

import heroImage from '../../../../public/images/home/hero.webp';
import step1 from '../../../../public/images/home/step-1-book.png';
import step2 from '../../../../public/images/home/step-2-assign.png';
import step3 from '../../../../public/images/home/step-3-work.png';
import step4 from '../../../../public/images/home/step-4-rate.png';
import joinImage from '../../../../public/images/home/join-worker.webp';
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
        <h2 className="text-2xl leading-snug font-bold text-balance sm:text-3xl">{title}</h2>
        {text ? <p className="text-base text-muted-foreground sm:text-lg">{text}</p> : null}
      </div>
      {action}
    </div>
  );
}

const HERO_FACTS = ['বুকিং দিতে টাকা লাগে না', 'কাজ দেখে তারপর টাকা', 'আসল গ্রাহকের রেটিং'];

/** What a customer can count on: shown in the trust card over the hero photo. */
const VETTING = [
  'NID দিয়ে যাচাইকৃত মিস্ত্রী',
  'দ্রুত সেবা',
  'স্বচ্ছ লেনদেন',
  'গ্রাহক সহায়তা',
  'প্রতি কাজের পরে রেটিং',
];

export function Hero() {
  return (
    <section className="border-b bg-surface">
      <div className="container-page grid items-center gap-12 py-12 sm:py-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-20 2xl:py-28">
        <div className="flex flex-col gap-6">
          <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
            <MapPin className="size-4 text-primary" aria-hidden />
            ফুলবাড়ীয়া উপজেলা, ময়মনসিংহ
          </p>
          <h1 className="text-4xl leading-tight font-bold text-balance sm:text-5xl sm:leading-tight xl:text-[3.5rem] xl:leading-[1.15]">
            আপনার নির্মাণ ও মেরামতের সব সমাধান এক ঠিকানায়
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground">
            দক্ষ মিস্ত্রী খুঁজুন, নির্মাণ সামগ্রী কিনুন এবং সহজেই সার্ভিস বুক করুন।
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

        <div className="relative">
          <Image
            src={heroImage}
            alt="একজন মিস্ত্রী গ্রাহকের বাসায় সুইচবোর্ড ঠিক করছেন"
            priority
            placeholder="blur"
            sizes="(min-width: 1024px) 40vw, 100vw"
            className="aspect-[4/3] w-full rounded-lg object-cover"
          />
          <div className="absolute -bottom-6 left-4 flex items-start gap-3 rounded-lg border bg-card p-4 shadow-raised sm:left-6 lg:-left-8">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <div className="flex flex-col gap-1.5">
              <p className="font-semibold">প্রত্যেক মিস্ত্রী যাচাই করা</p>
              <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                {VETTING.map((item) => (
                  <li key={item} className="flex items-center gap-1.5">
                    <Check className="size-3.5 text-primary" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const STEPS: readonly { title: string; text: string; image: StaticImageData }[] = [
  {
    title: 'সেবা নির্বাচন করুন',
    text: 'আপনার প্রয়োজনীয় সেবা নির্বাচন করুন, যেমন রাজমিস্ত্রী, কাঠমিস্ত্রী, প্লাম্বার মিস্ত্রী।',
    image: step1,
  },
  {
    title: 'মিস্ত্রী খুঁজুন',
    text: 'আপনার এলাকার অভিজ্ঞ ও যাচাইকৃত মিস্ত্রীদের তালিকা থেকে পছন্দের মিস্ত্রী নির্বাচন করুন।',
    image: step2,
  },
  {
    title: 'কাজ বুক করুন',
    text: 'কাজের বিবরণ, ঠিকানা, সময় নির্ধারণ করে মিস্ত্রী বুক করুন।',
    image: step3,
  },
  {
    title: 'কাজের মূল্য পরিশোধ করুন',
    text: 'কাজ সম্পন্ন হওয়ার পর নির্ধারিত নিয়ম অনুযায়ী বিকাশ, নগদ অথবা ক্যাশ-এ মূল্য পরিশোধ করুন, রেটিং দিন।',
    image: step4,
  },
];

const STEP_NUMBERS = ['০১', '০২', '০৩', '০৪'];

export function HowItWorks() {
  return (
    <section className="border-y bg-surface">
      <div className="container-page flex flex-col gap-10 py-16 sm:py-20">
        <SectionHeading
          title="কীভাবে কাজ করে"
          text="বুকিং থেকে টাকা পেমেন্ট পর্যন্ত চারটি সহজ ধাপ।"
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
          {STEPS.map(({ title, text, image }, i) => (
            <li key={title} className="flex flex-col gap-3">
              <Image
                src={image}
                alt=""
                sizes="(min-width: 1280px) 22vw, (min-width: 640px) 45vw, 90vw"
                className="aspect-[4/3] w-full rounded-lg border bg-background object-contain p-4"
              />
              <span className="mt-2 inline-flex w-fit items-center rounded-full bg-secondary px-2.5 py-0.5 text-sm font-semibold text-primary">
                ধাপ {STEP_NUMBERS[i]}
              </span>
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
    title: 'অগ্রিম টাকা লাগে না',
    text: 'কাজ শুরু করার আগে কোনো অগ্রিম টাকা দিতে হবে না। কাজ সম্পন্ন হওয়ার পর নির্ধারিত নিয়ম অনুযায়ী বিল পরিশোধ করুন।',
  },
  {
    icon: Star,
    title: 'আসল গ্রাহকের রেটিং',
    text: 'শুধুমাত্র সার্ভিস গ্রহণকারী গ্রাহকরাই তাদের অভিজ্ঞতা অনুযায়ী রেটিং ও মতামত দিতে পারবেন। এতে মিস্ত্রী নির্বাচনে সঠিক সিদ্ধান্ত নিতে সুবিধা হবে।',
  },
  {
    icon: BadgeCheck,
    title: 'ছবিতে কাজের প্রমাণ',
    text: 'কাজের আগের ও পরের ছবি বুকিংয়ের সঙ্গে সংরক্ষিত থাকবে। প্রয়োজন অনুযায়ী যে কোনো সময় বুকিং থেকে ছবিগুলো দেখে নিতে পারবেন।',
  },
  {
    icon: MessageSquareWarning,
    title: 'সমস্যা হলে আমরা আছি',
    text: 'কাজ চলাকালীন বা কাজ শেষে কোনো সমস্যা হলে আমাদের সাথে যোগাযোগ করুন। আমরা উভয় পক্ষের সাথে কথা বলে সমাধানে সহযোগিতা করব।',
  },
];

export function WhyUs() {
  return (
    <section className="border-y bg-surface">
      <div className="container-page grid items-start gap-10 py-16 sm:py-20 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <SectionHeading
          title="আপনার কাজ, আমাদের দায়িত্ব"
          text="মিস্ত্রী বাছাই থেকে কাজ শেষ হওয়া পর্যন্ত প্রতিটি ধাপে আমরা আপনার পাশে আছি।"
        />
        <ul className="grid gap-4 sm:grid-cols-2">
          {PROMISES.map(({ icon: Icon, title, text }) => (
            <li
              key={title}
              className="flex flex-col gap-3 rounded-lg border bg-background p-6 transition-shadow hover:shadow-raised"
            >
              <span className="flex size-11 items-center justify-center rounded-md bg-secondary text-primary">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const WORKER_BENEFITS = [
  'ঘরে বসেই নতুন কাজের খবর পান',
  'মোবাইলে দেখুন কাজের বিস্তারিত তথ্য',
  'নিজের পছন্দ অনুযায়ী কাজ গ্রহণ করুন',
  'কাজের পারিশ্রমিক বুঝে নিন সরাসরি',
  'রেটিং ও সুনামের মাধ্যমে বাড়িয়ে নিন কাজের সুযোগ',
];

/** /become-worker sends a signed-out visitor to login first, which also links to register. */
export function JoinAsWorker() {
  return (
    <section className="bg-secondary">
      <div className="container-page grid items-center gap-10 py-14 sm:py-16 lg:grid-cols-2 lg:gap-16">
        <div className="flex flex-col items-start gap-4">
          <h2 className="text-3xl leading-snug font-bold text-foreground">
            আপনি কি একজন দক্ষ মিস্ত্রী?
          </h2>
          <p className="max-w-xl text-lg text-muted-foreground">
            আপনার দক্ষতা ও কাজের অভিজ্ঞতাকে কাজে লাগিয়ে নতুন কাজের সুযোগ তৈরি করুন। প্রয়োজনীয় তথ্য: জাতীয়
            পরিচয়পত্র, NID দিয়ে আবেদন করুন। পরে যাচাই বাছাই শেষে আপনার মিস্ত্রী প্রোফাইল আইডি তৈরি হবে।
          </p>
          <ul className="flex flex-col gap-2.5">
            {WORKER_BENEFITS.map((benefit) => (
              <li key={benefit} className="flex gap-2.5">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-3.5" aria-hidden />
                </span>
                <span className="text-base font-medium">{benefit}</span>
              </li>
            ))}
          </ul>
          <Button asChild variant="action" className="mt-2 h-12 px-6 text-base font-semibold">
            <Link href="/become-worker">
              মিস্ত্রী হিসেবে যোগ দিন
              <ArrowRight className="size-5" aria-hidden />
            </Link>
          </Button>
        </div>
        <Image
          src={joinImage}
          alt="ইলেকট্রিশিয়ান, প্লাম্বার আর রাজমিস্ত্রী একসাথে দাঁড়িয়ে"
          placeholder="blur"
          sizes="(min-width: 1024px) 45vw, 100vw"
          className="aspect-[4/3] w-full rounded-lg object-cover"
        />
      </div>
    </section>
  );
}
