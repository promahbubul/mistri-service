import { Brand } from '@/components/layout/brand';

/** Centered column for login, register and password screens (K3). */
export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10">
      <Brand />
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
