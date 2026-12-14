'use client';

import { Search } from 'lucide-react';
import { useEffect, useRef, type FormEvent } from 'react';

import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const trimmed = (text: string) => text.trim() || undefined;

export interface SearchBoxProps {
  /** What is typed. */
  value: string;
  onValueChange: (value: string) => void;
  /** Runs a moment after typing stops, at once on Enter or when the box is emptied. */
  onSearch: (q: string | undefined) => void;
  label: string;
  placeholder?: string;
  maxLength?: number;
  /** Turns the typed text into the query; nothing searchable gives undefined. */
  normalize?: (text: string) => string | undefined;
  delay?: number;
  className?: string;
}

/** A search field that searches while the admin types, with no "খুঁজুন" button to press. */
export function SearchBox({
  value,
  onValueChange,
  onSearch,
  label,
  placeholder,
  maxLength,
  normalize = trimmed,
  delay = 400,
  className,
}: SearchBoxProps) {
  const latest = useRef({ onSearch, normalize });
  const applied = useRef(normalize(value));
  useEffect(() => {
    latest.current = { onSearch, normalize };
  });

  const apply = (text: string) => {
    const next = latest.current.normalize(text);
    if (next === applied.current) return;
    applied.current = next;
    latest.current.onSearch(next);
  };

  useEffect(() => {
    const timer = setTimeout(() => apply(value), value === '' ? 0 : delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    apply(value);
  };

  return (
    <form role="search" className={cn('relative sm:max-w-xl', className)} onSubmit={submit}>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        className="h-11 pl-9"
        maxLength={maxLength}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
      />
    </form>
  );
}
