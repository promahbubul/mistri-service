import type { Metadata, Viewport } from 'next';
import { Anek_Bangla, Noto_Sans_Bengali } from 'next/font/google';

import { Providers } from '@/components/providers';
import { ThemeScript } from '@/components/theme/theme-script';
import { SITE_OPEN_GRAPH, SITE_URL } from '@/server/site';

import './globals.css';

/** Body text: the most complete Bangla shaping (conjuncts) and easy to read at small sizes. */
const notoSansBengali = Noto_Sans_Bengali({
  variable: '--font-noto-sans-bengali',
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

/** Headings: a modern Bangla face that gives the brand its own look. */
const anekBangla = Anek_Bangla({
  variable: '--font-anek-bangla',
  subsets: ['bengali', 'latin'],
  weight: ['500', '600', '700'],
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'মিস্ত্রী ২৪/৭',
    template: '%s · মিস্ত্রী ২৪/৭',
  },
  description: 'ফুলবাড়িয়ায় যাচাই করা মিস্ত্রী বুক করুন: ইলেকট্রিশিয়ান, প্লাম্বার, রাজমিস্ত্রী আরও অনেক।',
  // "./" is the address of the page itself, without filters such as ?skill=.
  alternates: { canonical: './' },
  // Next.js copies each page's own title and description into these.
  openGraph: SITE_OPEN_GRAPH,
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#0b7d45' },
    { media: '(prefers-color-scheme: dark)', color: '#0a120e' },
  ],
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="bn"
      className={`${notoSansBengali.variable} ${anekBangla.variable} h-full antialiased`}
      // ThemeScript adds .dark before React loads; React must not undo it.
      suppressHydrationWarning
    >
      <head>
        <ThemeScript />
      </head>
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
