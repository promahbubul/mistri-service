import {
  ROLE_LABELS,
  USER_STATUS_LABELS,
  formatPhoneLocal,
  type StaffMember,
  type StaffRole,
} from '@/contracts';
import { createColumnHelper } from '@tanstack/react-table';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { formatDate } from '@/lib/format';

/** What each role may do, in the words the admin reads (contracts/staff.ts). */
export const ROLE_HINTS: Record<StaffRole, string> = {
  ADMIN: 'সব কিছু: টাকা-পয়সা, সেটিং, SMS, রিপোর্ট, অডিট লগ আর স্টাফ।',
  MANAGER: 'রোজকার কাজ: বুকিং, মিস্ত্রী, গ্রাহক, অভিযোগ, রিভিউ, অর্ডার, পণ্য, বিভাগ ও এলাকা।',
};

export function StaffRoleBadge({ role }: { role: StaffRole }) {
  return <Badge className="bg-primary/10 text-primary">{ROLE_LABELS[role]}</Badge>;
}

const column = createColumnHelper<StaffMember>();

/** The admin's staff table; a click opens the person's own page. */
export const staffColumns = (myId: string | undefined) => [
  column.accessor((member) => member.name ?? '', {
    id: 'name',
    header: 'নাম',
    cell: ({ row: { original } }) => (
      <span className="flex flex-col items-start">
        <Link href={`/admin/staff/${original.id}`} className="font-medium hover:text-primary">
          {original.name || 'নাম দেওয়া নেই'}
          {original.id === myId ? <span className="text-muted-foreground"> (আপনি)</span> : null}
        </Link>
        <span className="text-xs text-muted-foreground">{formatPhoneLocal(original.phone)}</span>
      </span>
    ),
  }),
  column.accessor('role', {
    header: 'রোল',
    cell: ({ getValue }) => <StaffRoleBadge role={getValue()} />,
  }),
  column.accessor('status', {
    header: 'অবস্থা',
    cell: ({ getValue }) => (
      <Badge variant={getValue() === 'BLOCKED' ? 'destructive' : 'secondary'}>
        {USER_STATUS_LABELS[getValue()]}
      </Badge>
    ),
  }),
  column.accessor('lastLoginAt', {
    header: 'শেষ লগইন',
    cell: ({ row: { original } }) =>
      original.lastLoginAt ? (
        formatDate(original.lastLoginAt)
      ) : (
        <span className="text-muted-foreground">কখনো না</span>
      ),
  }),
  column.accessor('createdAt', {
    header: 'যোগ হয়েছেন',
    meta: { wide: true },
    cell: ({ getValue }) => formatDate(getValue()),
  }),
];
