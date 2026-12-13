import type { Metadata } from 'next';
import Link from 'next/link';

import { formatDate } from '@/lib/format';

import { APPROVED_ON } from '../approval';

export interface LegalText {
  title: string;
  intro: string;
  sections: readonly {
    title: string;
    paragraphs?: readonly string[];
    items?: readonly string[];
  }[];
}

/** A draft is not for search engines. */
export const legalMetadata = ({ title, intro }: LegalText): Metadata => ({
  title,
  description: intro,
  ...(APPROVED_ON ? {} : { robots: { index: false } }),
});

/** The privacy policy or the terms: one long, plain text page. */
export function LegalPage({ text }: { text: LegalText }) {
  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 leading-relaxed">
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-bold">{text.title}</h1>
        {APPROVED_ON ? (
          <p className="text-sm text-muted-foreground">
            কার্যকর: {formatDate(`${APPROVED_ON}T00:00:00Z`)}
          </p>
        ) : (
          <p role="note" className="rounded-lg border border-action bg-action/10 px-4 py-3">
            এটা খসড়া। চূড়ান্ত হওয়ার আগে লেখা বদলাতে পারে।
          </p>
        )}
        <p>{text.intro}</p>
      </header>
      {text.sections.map((section) => (
        <section key={section.title} className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{section.title}</h2>
          {section.paragraphs?.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          {section.items ? (
            <ul className="list-disc space-y-1.5 pl-5 marker:text-primary">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}
      <p className="border-t pt-4">
        কিছু জানার থাকলে{' '}
        <Link href="/contact" className="font-medium text-primary underline underline-offset-4">
          যোগাযোগ করুন
        </Link>
        ।
      </p>
    </article>
  );
}
