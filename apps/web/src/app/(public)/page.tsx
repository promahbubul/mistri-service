import { Hero, HowItWorks, JoinAsWorker, WhyUs } from '@/features/home/components/home-sections';
import { TopWorkers } from '@/features/home/components/top-workers';
import { SkillGrid } from '@/features/worker-search/components/skill-grid';

/** The landing page. Title and description are the site's own (app/layout.tsx). */
export default function HomePage() {
  return (
    <>
      <Hero />
      <section className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-10">
        <h2 className="text-2xl font-bold">কী কাজ করাতে চান?</h2>
        <SkillGrid />
      </section>
      <HowItWorks />
      <TopWorkers />
      <WhyUs />
      <JoinAsWorker />
    </>
  );
}
