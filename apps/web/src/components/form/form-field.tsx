import type { ReactNode } from 'react';

import { Label } from '@/components/ui/label';

export interface FormFieldProps {
  id: string;
  label: string;
  /** Validation message for this field (Bangla). */
  error?: string;
  hint?: string;
  children: ReactNode;
}

/**
 * Label + control + message. The control must use `id`, `aria-invalid` and
 * `aria-describedby={describedBy(id, …)}` so screen readers read the message.
 */
export function FormField({ id, label, error, hint, children }: FormFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** The aria-describedby value matching FormField's message. */
export function describedBy(id: string, error?: string, hint?: string): string | undefined {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}
