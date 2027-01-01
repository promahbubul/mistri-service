'use client';

import {
  CONTACT_MESSAGE_STATUS_LABELS,
  formatPhoneLocal,
  type ContactMessage,
  type ContactMessageStatus,
} from '@/contracts';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toApiError } from '@/lib/api-error';

import { useSetContactMessageStatus } from '../hooks';

const TONES: Record<ContactMessageStatus, string> = {
  NEW: 'bg-destructive/10 text-destructive',
  READ: 'bg-action/15 text-foreground',
  DONE: 'bg-primary/10 text-primary',
};

export function ContactStatusBadge({ status }: { status: ContactMessageStatus }) {
  return (
    <Badge variant="secondary" className={TONES[status]}>
      {CONTACT_MESSAGE_STATUS_LABELS[status]}
    </Badge>
  );
}

/** Name with a tap-to-call number. */
export function Sender({ message }: { message: ContactMessage }) {
  return (
    <span className="flex flex-col">
      <span className="font-medium">{message.name}</span>
      <a
        href={`tel:${message.phone}`}
        className="text-sm whitespace-nowrap text-primary underline-offset-4 hover:underline"
      >
        {formatPhoneLocal(message.phone)}
      </a>
    </span>
  );
}

/** The next step for a message: NEW → READ → DONE, and DONE can be opened again. */
const NEXT: Record<ContactMessageStatus, { status: ContactMessageStatus; label: string }[]> = {
  NEW: [
    { status: 'READ', label: 'দেখা হয়েছে' },
    { status: 'DONE', label: 'সমাধান হয়েছে' },
  ],
  READ: [{ status: 'DONE', label: 'সমাধান হয়েছে' }],
  DONE: [{ status: 'READ', label: 'আবার খুলুন' }],
};

export function StatusActions({ message }: { message: ContactMessage }) {
  const setStatus = useSetContactMessageStatus();
  const busy = setStatus.isPending && setStatus.variables.id === message.id;
  return (
    <div className="flex flex-wrap gap-2">
      {NEXT[message.status].map(({ status, label }) => (
        <Button
          key={status}
          size="sm"
          variant={status === 'DONE' ? 'default' : 'outline'}
          className="min-h-9"
          disabled={busy}
          onClick={() =>
            setStatus.mutate(
              { id: message.id, status },
              {
                onSuccess: () => toast.success(CONTACT_MESSAGE_STATUS_LABELS[status]),
                onError: (failure) => toast.error(toApiError(failure).message),
              },
            )
          }
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
