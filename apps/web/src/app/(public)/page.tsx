import { BadgeCheck } from 'lucide-react';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SkillGrid } from '@/features/worker-search/components/skill-grid';

/** Temporary home page with the skill grid; the real landing page is Phase H. */
export default function HomePage() {
  return (
    <>
      <section className="mx-auto flex w-full max-w-5xl flex-col items-start gap-5 px-4 py-16">
        <Badge>
          <BadgeCheck aria-hidden />
          যাচাই করা মিস্ত্রী
        </Badge>
        <h1 className="text-3xl leading-snug font-bold sm:text-4xl">
          দরকারি কাজের জন্য
          <br />
          বিশ্বস্ত মিস্ত্রী, ঘরে বসেই
        </h1>
        <p className="max-w-prose text-muted-foreground">
          ইলেকট্রিশিয়ান, প্লাম্বার, রাজমিস্ত্রী, রং মিস্ত্রী আরও অনেক। ফুলবাড়িয়ায় NID দিয়ে যাচাই করা মিস্ত্রী
          বুক করুন।
        </p>
        <Button asChild variant="action" size="lg">
          <Link href="/workers">মিস্ত্রী খুঁজুন</Link>
        </Button>
      </section>
      <section className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pb-16">
        <h2 className="text-xl font-bold">কাজের বিভাগ</h2>
        <SkillGrid />
      </section>
    </>
  );
}
