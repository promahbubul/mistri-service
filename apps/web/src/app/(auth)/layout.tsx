import { Brand } from '@/components/layout/brand';
import { ThemeToggle } from '@/components/theme/theme-toggle';

/** Centered column for login, register and password screens (K3). */
export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <main className="relative isolate flex flex-1 flex-col items-center justify-center gap-8 px-4 py-12">
      <div aria-hidden className="absolute inset-0 -z-10 bg-glow" />
      <ThemeToggle className="absolute top-4 right-4" />
      <Brand size="lg" priority />
      <div className="w-full max-w-md">{children}</div>
    </main>
  );
}
