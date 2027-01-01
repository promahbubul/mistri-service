import { CONTACT_TOPICS, CONTACT_TOPIC_LABELS } from '@/contracts';
import { CheckCircle2 } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';

import { BangladeshMap } from '@/features/contact/components/bangladesh-map';
import { ContactForm } from '@/features/contact/components/contact-form';
import { ContactWays } from '@/features/contact/components/contact-ways';
import { TOPIC_DESCRIPTIONS, VISION_POINTS } from '@/features/contact/content';
import { toBanglaDigits } from '@/lib/format';

import contactImage from '../../../../public/images/pages/contact.webp';

export const metadata: Metadata = {
  title: 'যোগাযোগ',
  description:
    'মিস্ত্রী, নির্মাণসামগ্রী, দোকানের পণ্য বিক্রি বা অ্যাকাউন্টের সাহায্যে MISTRI 24 SEVEN-এর সঙ্গে ফোন, WhatsApp বা অনলাইন ফর্মে যোগাযোগ করুন।',
};

export default function ContactPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-14 px-4 py-10 sm:px-6 sm:py-14">
      <section className="grid items-center gap-6 sm:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h1 className="text-3xl font-bold sm:text-4xl">যোগাযোগ ব্যবস্থা</h1>
          <p className="text-lg text-muted-foreground">আমরা আছি আপনার যোগাযোগের অপেক্ষায়</p>
        </div>
        <Image
          src={contactImage}
          alt="সাপোর্টের একজন কর্মী ফোনে গ্রাহকের সাথে কথা বলছেন"
          priority
          placeholder="blur"
          sizes="(min-width: 640px) 480px, 100vw"
          className="aspect-[3/2] w-full rounded-lg object-cover"
        />
      </section>

      <section aria-labelledby="topics" className="flex flex-col gap-5">
        <header className="flex flex-col gap-1">
          <h2 id="topics" className="text-2xl font-semibold">
            কী বিষয়ে আমাদের সঙ্গে যোগাযোগ করবেন?
          </h2>
          <p className="text-muted-foreground">আপনার প্রয়োজন অনুযায়ী সঠিক বিভাগে যোগাযোগ করুন।</p>
        </header>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CONTACT_TOPICS.map((topic, index) => (
            <li key={topic} className="flex flex-col gap-2 rounded-xl border bg-card p-5">
              <span className="flex size-9 items-center justify-center rounded-full bg-action/15 font-semibold text-action">
                {toBanglaDigits(String(index + 1))}
              </span>
              <h3 className="font-semibold">{CONTACT_TOPIC_LABELS[topic]}</h3>
              <p className="text-muted-foreground">{TOPIC_DESCRIPTIONS[topic]}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="ways" className="flex flex-col gap-5">
        <header className="flex flex-col gap-1">
          <h2 id="ways" className="text-2xl font-semibold">
            আপনার সুবিধামতো যোগাযোগ করুন
          </h2>
          <p className="text-muted-foreground">কথা বলুন, লিখুন অথবা সরাসরি দেখা করুন</p>
        </header>
        <ContactWays />
      </section>

      <section className="flex flex-col gap-3 rounded-2xl bg-primary px-6 py-8 text-primary-foreground sm:px-10">
        <p className="text-xl font-semibold">
          মিস্ত্রী খুঁজছেন? নির্মাণসামগ্রী কিনতে চান? নিজের পণ্য বিক্রি করতে চান? অথবা আমাদের কোনো সেবা
          সম্পর্কে জানতে চান?
        </p>
        <p className="opacity-90">
          আপনার প্রয়োজন যেটিই হোক, MISTRI 24 SEVEN-এর সঙ্গে কথা বলুন। আপনার কথা শুনতে, প্রয়োজন বুঝতে এবং
          সঠিক দিকনির্দেশনা দিতে আমরা প্রস্তুত।
        </p>
      </section>

      <section aria-labelledby="reach" className="flex flex-col gap-5">
        <h2 id="reach" className="text-2xl font-semibold">
          সারা বাংলাদেশে আমাদের যোগাযোগ ও সেবার লক্ষ্য
        </h2>
        <div className="grid items-center gap-8 md:grid-cols-[2fr_3fr]">
          <BangladeshMap />
          <div className="flex flex-col gap-4">
            <h3 className="text-xl font-semibold">ফুলবাড়ীয়া থেকে সারা বাংলাদেশ</h3>
            <p className="text-muted-foreground">
              MISTRI 24 SEVEN-এর যাত্রা শুরু ফুলবাড়ীয়া উপজেলা ও ১৩টি ইউনিয়ন, ময়মনসিংহ থেকে। আমাদের লক্ষ্য
              ধীরে ধীরে বাংলাদেশের প্রতিটি জেলা, উপজেলা ও এলাকায় একটি নির্ভরযোগ্য সেবা ও ব্যবসায়িক
              নেটওয়ার্ক গড়ে তোলা।
            </p>
            <p className="font-medium">আমরা এমন একটি প্ল্যাটফর্ম তৈরি করতে চাই, যেখানে—</p>
            <ul className="flex flex-col gap-2">
              {VISION_POINTS.map((point) => (
                <li key={point} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section
        id="contact-form"
        aria-labelledby="form"
        className="flex scroll-mt-24 flex-col gap-5"
      >
        <header className="flex flex-col gap-1">
          <h2 id="form" className="text-2xl font-semibold">
            অনলাইন যোগাযোগ ফর্ম
          </h2>
          <p className="text-muted-foreground">আপনার তথ্য দিয়ে আমাদের কাছে বার্তা পাঠান।</p>
        </header>
        <ContactForm />
      </section>
    </div>
  );
}
