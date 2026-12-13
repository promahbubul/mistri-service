'use client';

import { Moon, Sun } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { THEME_STORAGE_KEY } from './theme-script';

/**
 * Switches light ↔ dark and remembers the choice. The icon comes from CSS (`dark:`), so the
 * server and the browser render the same markup and nothing flickers.
 */
export function ThemeToggle({ className }: { className?: string }) {
  function toggle() {
    const root = document.documentElement;
    const dark = !root.classList.contains('dark');
    root.classList.toggle('dark', dark);
    root.style.colorScheme = dark ? 'dark' : 'light';
    try {
      localStorage.setItem(THEME_STORAGE_KEY, dark ? 'dark' : 'light');
    } catch {
      // Private mode: the choice lasts for this page only.
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={toggle}
      aria-label="লাইট বা ডার্ক মোড বদলান"
      title="লাইট / ডার্ক মোড"
      className={cn('size-10 rounded-full', className)}
    >
      <Sun className="size-5 dark:hidden" aria-hidden />
      <Moon className="hidden size-5 dark:block" aria-hidden />
    </Button>
  );
}
