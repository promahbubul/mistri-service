'use client';

import { Menu, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';

/** Phones and tablets: a menu button that slides the sidebar in from the left. */
export function MobileSidebar({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // A link was followed: close the menu.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className="size-10 lg:hidden"
        aria-expanded={open}
        aria-controls="mobile-sidebar"
        aria-label="মেনু খুলুন"
        onClick={() => setOpen(true)}
      >
        <Menu className="size-5" aria-hidden />
      </Button>
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="মেনু বন্ধ করুন"
            className="absolute inset-0 bg-black/40"
            onClick={() => setOpen(false)}
          />
          <div
            id="mobile-sidebar"
            role="dialog"
            aria-modal="true"
            aria-label="মেনু"
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-sidebar pt-[env(safe-area-inset-top)] shadow-raised"
          >
            <div className="flex h-14 items-center justify-end border-b px-2">
              <Button
                type="button"
                variant="ghost"
                className="size-10"
                aria-label="মেনু বন্ধ করুন"
                onClick={() => setOpen(false)}
              >
                <X className="size-5" aria-hidden />
              </Button>
            </div>
            <div className="flex flex-1 flex-col overflow-y-auto">{children}</div>
          </div>
        </div>
      ) : null}
    </>
  );
}
