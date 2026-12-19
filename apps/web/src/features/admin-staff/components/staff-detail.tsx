'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ROLE_LABELS,
  STAFF_ROLES,
  USER_STATUS_LABELS,
  formatPhoneLocal,
  type StaffMember,
  type StaffRole,
  type UpdateStaffBody,
} from '@/contracts';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { EmptyState } from '@/components/feedback/empty-state';
import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { DetailPage } from '@/components/layout/detail-page';
import { DetailColumns } from '@/components/layout/detail-sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ResetPasswordCard } from '@/features/admin-users/components/reset-password-card';
import { applyApiError } from '@/features/auth/errors';
import { useMe } from '@/features/auth/hooks';
import { DetailRow } from '@/features/bookings/components/detail-row';
import { nameFormSchema, type NameFormValues } from '@/features/profile/schemas';
import { Section } from '@/features/shop/components/order-parts';
import { toApiError } from '@/lib/api-error';
import { formatDate, formatDateTime } from '@/lib/format';
import { SearchX } from 'lucide-react';

import { useStaff, useUpdateStaff } from '../hooks';

import { ROLE_HINTS, StaffRoleBadge } from './staff-columns';

/** One staff member. The whole list is short, so the person comes from it. */
export function StaffDetailPage() {
  const { id } = useParams<{ id: string }>();
  const staff = useStaff();
  const me = useMe().data;
  return (
    <DetailPage
      back={{ href: '/admin/staff', label: 'সব স্টাফ' }}
      query={staff}
      missing="এই স্টাফ পাওয়া যায়নি"
    >
      {(members) => {
        const member = members.find((row) => row.id === id);
        return member ? (
          <Details key={member.id} member={member} self={member.id === me?.id} />
        ) : (
          <EmptyState icon={SearchX} title="এই স্টাফ পাওয়া যায়নি" />
        );
      }}
    </DetailPage>
  );
}

function Details({ member, self }: { member: StaffMember; self: boolean }) {
  const blocked = member.status === 'BLOCKED';
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold break-words">{member.name || 'নাম দেওয়া নেই'}</h1>
        <StaffRoleBadge role={member.role} />
        <Badge variant={blocked ? 'destructive' : 'secondary'}>
          {USER_STATUS_LABELS[member.status]}
        </Badge>
      </div>
      <DetailColumns
        main={
          self ? (
            <Section title="এটা আপনার অ্যাকাউন্ট">
              <p>নিজের রোল বা অবস্থা বদলানো যায় না। নাম, ছবি আর পাসওয়ার্ড প্রোফাইলে বদলান।</p>
              <Button asChild variant="outline" className="h-11 w-fit px-5">
                <Link href="/admin/profile">আমার প্রোফাইল</Link>
              </Button>
            </Section>
          ) : (
            <>
              <NameSection member={member} />
              <AccessSection member={member} />
              <ResetPasswordCard userId={member.id} name={member.name} phone={member.phone} />
            </>
          )
        }
        side={
          <Section title="তথ্য">
            <dl className="flex flex-col gap-3">
              <DetailRow label="মোবাইল নম্বর" value={formatPhoneLocal(member.phone)} />
              <DetailRow label="যোগ হয়েছেন" value={formatDate(member.createdAt)} />
              <DetailRow
                label="শেষ লগইন"
                value={member.lastLoginAt ? formatDateTime(member.lastLoginAt) : 'কখনো না'}
              />
            </dl>
          </Section>
        }
      />
    </>
  );
}

function NameSection({ member }: { member: StaffMember }) {
  const update = useUpdateStaff();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<NameFormValues>({
    resolver: zodResolver(nameFormSchema),
    defaultValues: { name: member.name ?? '' },
  });
  const error = form.formState.errors.name?.message;
  const submit = form.handleSubmit(({ name }) => {
    setFormError(null);
    if (name === member.name) return setFormError('কিছু বদলানো হয়নি।');
    update.mutate(
      { id: member.id, body: { name } },
      {
        onSuccess: () => toast.success('নাম বদলানো হয়েছে'),
        onError: (problem) => setFormError(applyApiError(problem, ['name'], form.setError)),
      },
    );
  });
  return (
    <Section title="নাম">
      <form noValidate className="flex flex-col gap-3" onSubmit={(event) => void submit(event)}>
        <FormField id="staff-edit-name" label="স্টাফের নাম" error={error}>
          <Input
            id="staff-edit-name"
            autoComplete="off"
            className="h-11 max-w-md"
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy('staff-edit-name', error)}
            {...form.register('name')}
          />
        </FormField>
        <FormError message={formError} />
        <Button type="submit" className="h-11 w-fit px-5" disabled={update.isPending}>
          {update.isPending ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
        </Button>
      </form>
    </Section>
  );
}

/** Role and access. Each change is saved at once; taking the role away asks first. */
function AccessSection({ member }: { member: StaffMember }) {
  const router = useRouter();
  const update = useUpdateStaff();
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const blocked = member.status === 'BLOCKED';

  const change = (body: UpdateStaffBody, done: string, after?: () => void) => {
    setError(null);
    update.mutate(
      { id: member.id, body },
      {
        onSuccess: () => {
          toast.success(done);
          after?.();
        },
        onError: (problem) => setError(toApiError(problem).message),
      },
    );
  };

  return (
    <Section title="রোল ও অনুমতি">
      <FormField id="staff-edit-role" label="রোল" hint={ROLE_HINTS[member.role]}>
        <Select
          id="staff-edit-role"
          className="h-11 max-w-xs"
          value={member.role}
          disabled={update.isPending}
          onChange={(event) => {
            const role = STAFF_ROLES.find((value: StaffRole) => value === event.target.value);
            if (role && role !== member.role) {
              change({ role }, `${ROLE_LABELS[role]} করা হয়েছে`);
            }
          }}
        >
          {STAFF_ROLES.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </Select>
      </FormField>
      <FormError message={error} />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          className="h-11 px-4"
          disabled={update.isPending}
          onClick={() =>
            change(
              { status: blocked ? 'ACTIVE' : 'BLOCKED' },
              blocked ? 'আবার চালু হয়েছে' : 'বন্ধ করা হয়েছে',
            )
          }
        >
          {blocked ? 'অ্যাকাউন্ট চালু করুন' : 'অ্যাকাউন্ট বন্ধ করুন'}
        </Button>
        {confirmRemove ? (
          <>
            <Button
              variant="destructive"
              className="h-11 px-4"
              disabled={update.isPending}
              onClick={() =>
                change({ role: 'CUSTOMER' }, 'স্টাফ থেকে সরানো হয়েছে', () =>
                  router.push('/admin/staff'),
                )
              }
            >
              হ্যাঁ, সরান
            </Button>
            <Button variant="ghost" className="h-11" onClick={() => setConfirmRemove(false)}>
              না
            </Button>
          </>
        ) : (
          <Button
            variant="ghost"
            className="h-11 text-destructive"
            onClick={() => setConfirmRemove(true)}
          >
            স্টাফ থেকে সরান
          </Button>
        )}
      </div>
    </Section>
  );
}
