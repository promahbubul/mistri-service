'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ROLE_LABELS,
  STAFF_ROLES,
  USER_STATUS_LABELS,
  createStaffBodySchema,
  formatPhoneLocal,
  type CreateStaffBody,
  type CreateStaffResponse,
  type StaffMember,
} from '@/contracts';
import { Copy, ShieldCheck, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';

import { DataTable, DataTableSkeleton } from '@/components/data-table/data-table';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { PasswordInput } from '@/components/form/password-input';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { applyApiError } from '@/features/auth/errors';
import { useMe } from '@/features/auth/hooks';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';

import { useCreateStaff, useStaff } from '../hooks';

import { ROLE_HINTS, staffColumns, StaffRoleBadge } from './staff-columns';

/** The admin's "স্টাফ": who runs the panel, with their role. */
export function StaffView() {
  const staff = useStaff();
  const me = useMe().data;
  const columns = useMemo(() => staffColumns(me?.id), [me?.id]);

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
        {STAFF_ROLES.map((role) => (
          <li key={role}>
            <span className="font-semibold text-foreground">{ROLE_LABELS[role]}:</span>{' '}
            {ROLE_HINTS[role]}
          </li>
        ))}
      </ul>
      <AddStaffButton />
      {staff.isPending ? (
        <DataTableSkeleton />
      ) : staff.isError ? (
        <ErrorState
          message={toApiError(staff.error).message}
          onRetry={() => void staff.refetch()}
          retrying={staff.isRefetching}
        />
      ) : staff.data.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="এখনো কোনো স্টাফ নেই" />
      ) : (
        <DataTable
          label="স্টাফ"
          columns={columns}
          data={staff.data}
          getRowId={(member) => member.id}
          rowHref={(member) => `/admin/staff/${member.id}`}
          renderCard={(member) => <StaffCard member={member} self={member.id === me?.id} />}
        />
      )}
    </div>
  );
}

/** One staff member as a card, for phones. */
function StaffCard({ member, self }: { member: StaffMember; self: boolean }) {
  return (
    <Link
      href={`/admin/staff/${member.id}`}
      className="flex flex-col gap-1 rounded-xl bg-card p-4 shadow-soft outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="font-semibold break-words">
          {member.name || 'নাম দেওয়া নেই'}
          {self ? <span className="text-muted-foreground"> (আপনি)</span> : null}
        </span>
        <StaffRoleBadge role={member.role} />
      </span>
      <span className="text-sm text-muted-foreground">{formatPhoneLocal(member.phone)}</span>
      <span className="text-sm text-muted-foreground">
        {USER_STATUS_LABELS[member.status]} · শেষ লগইন{' '}
        {member.lastLoginAt ? formatDate(member.lastLoginAt) : 'কখনো না'}
      </span>
    </Link>
  );
}

type AddForm = z.input<typeof createStaffBodySchema>;

function AddStaffButton() {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<CreateStaffResponse | null>(null);
  const close = (next: boolean) => {
    setOpen(next);
    if (!next) setCreated(null);
  };
  return (
    <>
      <Button className="h-11 w-full px-4 sm:w-fit" onClick={() => setOpen(true)}>
        <UserPlus aria-hidden />
        নতুন স্টাফ
      </Button>
      <FormDialog
        open={open}
        onOpenChange={close}
        title="নতুন স্টাফ"
        description="নম্বরটা কোনো গ্রাহকের হলে তিনিই স্টাফ হবেন। পাসওয়ার্ড নিজে দিতে পারেন, না দিলে নতুন নম্বরে একটা অস্থায়ী পাসওয়ার্ড বানানো হবে।"
      >
        {created ? (
          <Created created={created} onDone={() => close(false)} />
        ) : (
          <AddForm onCreated={setCreated} />
        )}
      </FormDialog>
    </>
  );
}

function AddForm({ onCreated }: { onCreated: (created: CreateStaffResponse) => void }) {
  const create = useCreateStaff();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<AddForm, unknown, CreateStaffBody>({
    resolver: zodResolver(createStaffBodySchema),
    defaultValues: { name: '', phone: '', role: 'MANAGER', password: undefined },
  });
  const { errors } = form.formState;
  const submit = form.handleSubmit((body) => {
    setFormError(null);
    create.mutate(body, {
      onSuccess: onCreated,
      onError: (problem) =>
        setFormError(applyApiError(problem, ['name', 'phone', 'role', 'password'], form.setError)),
    });
  });
  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
      <FormField id="staff-name" label="নাম" error={errors.name?.message}>
        <Input
          id="staff-name"
          autoComplete="off"
          className="h-11"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={describedBy('staff-name', errors.name?.message)}
          {...form.register('name')}
        />
      </FormField>
      <FormField id="staff-phone" label="মোবাইল নম্বর" error={errors.phone?.message}>
        <Input
          id="staff-phone"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder="01XXXXXXXXX"
          className="h-11"
          aria-invalid={Boolean(errors.phone)}
          aria-describedby={describedBy('staff-phone', errors.phone?.message)}
          {...form.register('phone')}
        />
      </FormField>
      <FormField id="staff-role" label="রোল" error={errors.role?.message}>
        <Select id="staff-role" className="h-11" {...form.register('role')}>
          {STAFF_ROLES.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField
        id="staff-password"
        label="পাসওয়ার্ড (ঐচ্ছিক)"
        hint="খালি রাখলে নতুন নম্বরে একটা অস্থায়ী পাসওয়ার্ড বানানো হবে, গ্রাহকের নিজেরটা থাকবে। প্রথম লগইনে বদলাতে হবে।"
        error={errors.password?.message}
      >
        <PasswordInput
          id="staff-password"
          autoComplete="new-password"
          className="h-11"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={describedBy('staff-password', errors.password?.message, 'hint')}
          {...form.register('password', {
            setValueAs: (value: string) => (value === '' ? undefined : value),
          })}
        />
      </FormField>
      <FormError message={formError} />
      <Button type="submit" size="lg" className="h-11" disabled={create.isPending}>
        {create.isPending ? 'যোগ হচ্ছে…' : 'স্টাফ যোগ করুন'}
      </Button>
    </form>
  );
}

function Created({ created, onDone }: { created: CreateStaffResponse; onDone: () => void }) {
  const { staff, temporaryPassword } = created;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        <strong>{staff.name ?? 'স্টাফ'}</strong> ({formatPhoneLocal(staff.phone)}) এখন{' '}
        {ROLE_LABELS[staff.role]}।
      </p>
      {temporaryPassword ? (
        <>
          <div role="status" className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">পাসওয়ার্ড</p>
            <p className="rounded-lg bg-primary/10 p-3 font-mono text-2xl font-semibold tracking-wider break-all select-all">
              {temporaryPassword}
            </p>
          </div>
          <p className="text-sm">
            এটা <strong>একবারই দেখা যাবে</strong>। প্রথম লগইনে নতুন পাসওয়ার্ড বানাতে হবে।
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          আগের অ্যাকাউন্ট, তাই পাসওয়ার্ড বদলায়নি। নতুন করে লগইন করলে স্টাফ মেনু দেখবেন।
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {temporaryPassword ? (
          <Button
            variant="outline"
            className="h-11 px-4"
            onClick={() =>
              void navigator.clipboard
                .writeText(temporaryPassword)
                .then(() => toast.success('পাসওয়ার্ড কপি হয়েছে'))
                .catch(() => toast.error('কপি করা যায়নি, দেখে লিখে নিন'))
            }
          >
            <Copy aria-hidden />
            কপি করুন
          </Button>
        ) : null}
        <Button className="h-11 px-5" onClick={onDone}>
          হয়ে গেছে
        </Button>
      </div>
    </div>
  );
}
