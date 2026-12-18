'use client';

import type { LucideIcon } from 'lucide-react';
import { MoreHorizontal } from 'lucide-react';
import Link from 'next/link';
import { DropdownMenu as Menu } from 'radix-ui';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

const itemClass =
  'flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2.5 text-sm outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-muted';

/**
 * The "⋯" menu at the end of a table row. Not modal, so a dialog opened from an item gets the
 * page back as soon as the menu closes.
 */
export function RowActions({
  label,
  onOpenChange,
  children,
}: {
  /** Whose actions, for screen readers: e.g. the booking number. */
  label: string;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Menu.Root modal={false} onOpenChange={onOpenChange}>
      <Menu.Trigger asChild>
        <button
          type="button"
          aria-label={`${label}: কাজ`}
          className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=open]:bg-muted"
        >
          <MoreHorizontal className="size-4" aria-hidden />
        </button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          sideOffset={4}
          className="z-50 min-w-48 rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          {children}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function RowActionItem({
  icon: Icon,
  destructive,
  disabled,
  onSelect,
  children,
}: {
  icon?: LucideIcon;
  destructive?: boolean;
  disabled?: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <Menu.Item
      disabled={disabled}
      onSelect={onSelect}
      className={cn(itemClass, destructive && 'text-destructive')}
    >
      {Icon ? <Icon className="size-4" aria-hidden /> : null}
      {children}
    </Menu.Item>
  );
}

export function RowActionLink({
  icon: Icon,
  href,
  children,
}: {
  icon?: LucideIcon;
  href: string;
  children: ReactNode;
}) {
  const external = href.startsWith('tel:');
  return (
    <Menu.Item asChild className={itemClass}>
      {external ? (
        <a href={href}>
          {Icon ? <Icon className="size-4" aria-hidden /> : null}
          {children}
        </a>
      ) : (
        <Link href={href} scroll={false}>
          {Icon ? <Icon className="size-4" aria-hidden /> : null}
          {children}
        </Link>
      )}
    </Menu.Item>
  );
}

export function RowActionSeparator() {
  return <Menu.Separator className="my-1 h-px bg-border" />;
}

/** "লোড হচ্ছে…" while the row's full record (and so its allowed actions) arrives. */
export function RowActionNote({ children }: { children: ReactNode }) {
  return <p className="px-2.5 py-2 text-sm text-muted-foreground">{children}</p>;
}
