import Link from 'next/link';

import { Button } from '@/components/ui/button';
import {
  Hero,
  HowItWorks,
  JoinAsWorker,
  SectionHeading,
  WhyUs,
} from '@/features/home/components/home-sections';
import { TopWorkers } from '@/features/home/components/top-workers';
import { SkillGrid } from '@/features/worker-search/components/skill-grid';

/** The landing page. Title and description are the site's own (app/layout.tsx). */
export default function HomePage() {
  return (
    <>
      <Hero />
      <section className="container-page flex flex-col gap-8 py-16 sm:py-20">
        <SectionHeading
          title="কোন কাজের মিস্ত্রী লাগবে?"
          text="নির্মাণ থেকে মেরামত, সব কাজের জন্যই দক্ষ মিস্ত্রীদের তালিকা দেখুন।"
          action={
            <Button asChild variant="outline" className="h-11 px-5 text-base">
              <Link href="/workers">সকল মিস্ত্রী দেখুন</Link>
            </Button>
          }
        />
        <SkillGrid group="MISTRI" />
      </section>
      <section className="container-page flex flex-col gap-8 pb-16 sm:pb-20">
        <SectionHeading
          title="ইঞ্জিনিয়ার লাগবে?"
          text="বাড়ির নকশা, বিদ্যুতের লাইন, যন্ত্র বা সফটওয়্যার: ডিগ্রি যাচাই করা ইঞ্জিনিয়ার বেছে নিন।"
        />
        <SkillGrid group="ENGINEER" />
        <Link
          href="/workers?group=ENGINEER"
          className="w-fit self-center font-medium text-primary underline-offset-4 hover:underline"
        >
          সব ইঞ্জিনিয়ার দেখুন
        </Link>
      </section>
      <HowItWorks />
      <TopWorkers />
      <WhyUs />
      <JoinAsWorker />
    </>
  );
}
