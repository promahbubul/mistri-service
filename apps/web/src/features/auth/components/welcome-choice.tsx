import { ChevronRight, House, Wrench, type LucideIcon } from 'lucide-react';
import Link from 'next/link';

interface Choice {
  href: string;
  icon: LucideIcon;
  title: string;
  description: string;
}

const CHOICES: readonly Choice[] = [
  {
    href: '/overview',
    icon: House,
    title: 'মিস্ত্রী খুঁজছি',
    description: 'গ্রাহক হিসেবে কাজের জন্য মিস্ত্রী বুক করুন।',
  },
  {
    href: '/become-worker',
    icon: Wrench,
    title: 'মিস্ত্রী হিসেবে কাজ করতে চাই',
    description: 'আবেদন করুন। যাচাইয়ের পর কাজ পাবেন।',
  },
];

/** After registering: carry on as a customer, or apply to become a worker. */
export function WelcomeChoice() {
  return (
    <ul className="flex flex-col gap-3">
      {CHOICES.map(({ href, icon: Icon, title, description }) => (
        <li key={href}>
          <Link
            href={href}
            className="flex items-center gap-3 rounded-xl border bg-card p-4 outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="flex flex-1 flex-col gap-0.5">
              <span className="font-semibold">{title}</span>
              <span className="text-sm text-muted-foreground">{description}</span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
