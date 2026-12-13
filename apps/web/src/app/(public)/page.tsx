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
          eyebrow="সেবাসমূহ"
          title="কী কাজ করাতে চান?"
          text="বিভাগ বেছে নিন, ওই কাজের যাচাই করা মিস্ত্রীদের তালিকা দেখুন।"
          action={
            <Button asChild variant="link" className="h-11 px-0 text-base">
              <Link href="/workers">সব মিস্ত্রী দেখুন</Link>
            </Button>
          }
        />
        <SkillGrid />
      </section>
      <HowItWorks />
      <TopWorkers />
      <WhyUs />
      <JoinAsWorker />
    </>
  );
}
