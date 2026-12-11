import type { Metadata } from 'next';
import { Hind_Siliguri } from 'next/font/google';

import { Providers } from '@/components/providers';

import './globals.css';

const hindSiliguri = Hind_Siliguri({
  variable: '--font-hind-siliguri',
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'মিস্ত্রী ২৪/৭',
    template: '%s · মিস্ত্রী ২৪/৭',
  },
  description: 'ফুলবাড়িয়ায় যাচাই করা মিস্ত্রী বুক করুন: ইলেকট্রিশিয়ান, প্লাম্বার, রাজমিস্ত্রী আরও অনেক।',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="bn" className={`${hindSiliguri.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
