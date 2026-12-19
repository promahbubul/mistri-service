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
  type UpdateStaffBody,
} from '@/contracts';
import { Copy, KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { PasswordInput } from '@/components/form/password-input';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ResetPasswordCard } from '@/features/admin-users/components/reset-password-card';
import { applyApiError } from '@/features/auth/errors';
import { useMe } from '@/features/auth/hooks';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useCreateStaff, useStaff, useUpdateStaff } from '../hooks';

/** What each role may do, in the words the admin reads (contracts/staff.ts). */
const ROLE_HINTS = {
  ADMIN: 'সব কিছু: টাকা-পয়সা, সেটিং, SMS, রিপোর্ট, অডিট লগ আর স্টাফ।',
  MANAGER: 'রোজকার কাজ: বুকিং, মিস্ত্রী, গ্রাহক, অভিযোগ, অর্ডার, পণ্য, বিভাগ ও এলাকা।',
} as const;

/** The admin's "স্টাফ": who runs the panel, with their role. */
export function StaffView() {
  const staff = useStaff();
  const me = useMe().data;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 md:grid-cols-2">
        {STAFF_ROLES.map((role) => (
          <div key={role} className="flex items-start gap-3 rounded-xl bg-card shadow-soft p-4">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <p className="text-sm">
              <span className="font-semibold">{ROLE_LABELS[role]}:</span> {ROLE_HINTS[role]}
            </p>
          </div>
        ))}
      </div>
      <AddStaffButton />
      {staff.isPending ? (
        <ul aria-busy className="grid gap-3 lg:grid-cols-2">
          {Array.from({ length: 2 }, (_, i) => (
            <li key={i} className="h-40 animate-pulse rounded-xl bg-muted" />
          ))}
          <li className="sr-only">স্টাফের তালিকা আনা হচ্ছে…</li>
        </ul>
      ) : staff.isError ? (
        <ErrorState
          message={toApiError(staff.error).message}
          onRetry={() => void staff.refetch()}
          retrying={staff.isRefetching}
        />
      ) : staff.data.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="এখনো কোনো স্টাফ নেই" />
      ) : (
        <ul className="grid items-start gap-3 lg:grid-cols-2">
          {staff.data.map((member) => (
            <li key={member.id}>
              <StaffCard member={member} self={member.id === me?.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StaffCard({ member, self }: { member: StaffMember; self: boolean }) {
  const update = useUpdateStaff();
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const blocked = member.status === 'BLOCKED';

  const change = (body: UpdateStaffBody, done: string) => {
    setError(null);
    update.mutate(
      { id: member.id, body },
      {
        onSuccess: () => {
          setConfirmRemove(false);
          toast.success(done);
        },
        onError: (problem) => setError(toApiError(problem).message),
      },
    );
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="font-semibold break-words">
              {member.name || 'নাম দেওয়া নেই'}
              {self ? <span className="text-muted-foreground"> (আপনি)</span> : null}
            </h2>
            <a
              href={`tel:${member.phone}`}
              className="w-fit text-sm text-primary underline-offset-4 hover:underline"
            >
              {formatPhoneLocal(member.phone)}
            </a>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className="inline-flex h-6 items-center rounded-full bg-primary/10 px-2.5 text-xs font-semibold text-primary">
              {ROLE_LABELS[member.role]}
            </span>
            <span
              className={cn(
                'inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold',
                blocked ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground',
              )}
            >
              {USER_STATUS_LABELS[member.status]}
            </span>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          যোগ {formatDate(member.createdAt)} · শেষ লগইন{' '}
          {member.lastLoginAt ? formatDate(member.lastLoginAt) : 'কখনো না'}
        </p>
        {self ? (
          <p className="text-sm text-muted-foreground">নিজের রোল বা অবস্থা বদলানো যায় না।</p>
        ) : (
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-40">
              <FormField id={`role-${member.id}`} label="রোল">
                <Select
                  id={`role-${member.id}`}
                  className="h-10"
                  value={member.role}
                  disabled={update.isPending}
                  onChange={(event) => {
                    const role = STAFF_ROLES.find((value) => value === event.target.value);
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
            </div>
            <Button
              variant="outline"
              className="h-10"
              disabled={update.isPending}
              onClick={() =>
                change(
                  { status: blocked ? 'ACTIVE' : 'BLOCKED' },
                  blocked ? 'আবার চালু হয়েছে' : 'বন্ধ করা হয়েছে',
                )
              }
            >
              {blocked ? 'চালু করুন' : 'বন্ধ করুন'}
            </Button>
            {confirmRemove ? (
              <span className="flex flex-wrap items-center gap-2">
                <Button
                  variant="destructive"
                  className="h-10"
                  disabled={update.isPending}
                  onClick={() => change({ role: 'CUSTOMER' }, 'স্টাফ থেকে সরানো হয়েছে')}
                >
                  হ্যাঁ, সরান
                </Button>
                <Button variant="ghost" className="h-10" onClick={() => setConfirmRemove(false)}>
                  না
                </Button>
              </span>
            ) : (
              <Button
                variant="ghost"
                className="h-10 text-destructive"
                onClick={() => setConfirmRemove(true)}
              >
                স্টাফ থেকে সরান
              </Button>
            )}
            <Button
              variant="outline"
              className="h-10"
              aria-expanded={passwordOpen}
              onClick={() => setPasswordOpen((open) => !open)}
            >
              <KeyRound aria-hidden />
              পাসওয়ার্ড
            </Button>
          </div>
        )}
        {!self && passwordOpen ? (
          <div className="rounded-lg border p-3">
            <ResetPasswordCard bare userId={member.id} name={member.name} phone={member.phone} />
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </CardContent>
    </Card>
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
