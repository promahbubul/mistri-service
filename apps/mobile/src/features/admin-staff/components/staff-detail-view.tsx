import {
  ROLE_LABELS,
  USER_STATUS_LABELS,
  createStaffBodySchema,
  formatPhoneLocal,
  type StaffMember,
  type StaffRole,
  type UpdateStaffBody,
} from '@/contracts';
import { router } from 'expo-router';
import { SearchX } from 'lucide-react-native';
import { useState } from 'react';

import { ConfirmSheet } from '@/components/confirm-sheet';
import { DetailScreen } from '@/components/detail-screen';
import { FormError } from '@/components/form/form-error';
import { TextField } from '@/components/form/text-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Text } from '@/components/ui/text';
import { ResetPasswordCard } from '@/features/admin-users/components/reset-password-card';
import { DetailRow } from '@/features/bookings/components/booking-review';
import { toApiError } from '@/lib/api-error';
import { formatDate, formatDateTime } from '@/lib/format';
import { useSession } from '@/lib/session';

import { useStaff, useUpdateStaff } from '../hooks';

import { RolePicker } from './role-picker';

/** One staff member. The whole list is short, so the person comes from it. */
export function StaffDetailView({ id }: { id: string }) {
  const staff = useStaff();
  const { user } = useSession();
  return (
    <DetailScreen back="/admin-staff" query={staff} missing="এই স্টাফ পাওয়া যায়নি।">
      {(members) => {
        const member = members.find((row) => row.id === id);
        if (!member) {
          return (
            <EmptyState
              icon={SearchX}
              title="এই স্টাফ পাওয়া যায়নি"
              description="হয়তো স্টাফ থেকে সরানো হয়েছে।"
            />
          );
        }
        return (
          <>
            <Info member={member} />
            {member.id === user?.id ? (
              <Card>
                <Text color="textMuted">এটা আপনার অ্যাকাউন্ট। নিজের রোল বা অবস্থা বদলানো যায় না।</Text>
              </Card>
            ) : (
              <>
                <NameCard member={member} />
                <AccessCard member={member} />
                <ResetPasswordCard userId={member.id} name={member.name} phone={member.phone} />
              </>
            )}
          </>
        );
      }}
    </DetailScreen>
  );
}

function Info({ member }: { member: StaffMember }) {
  return (
    <Card>
      <Text variant="title">{member.name ?? 'নাম দেওয়া নেই'}</Text>
      <Badge
        label={`${ROLE_LABELS[member.role]} · ${USER_STATUS_LABELS[member.status]}`}
        tone={member.status === 'BLOCKED' ? 'danger' : 'success'}
      />
      <DetailRow label="মোবাইল নম্বর" value={formatPhoneLocal(member.phone)} />
      <DetailRow label="যোগ হয়েছেন" value={formatDate(member.createdAt)} />
      <DetailRow
        label="শেষ লগইন"
        value={member.lastLoginAt ? formatDateTime(member.lastLoginAt) : 'কখনো না'}
      />
    </Card>
  );
}

function NameCard({ member }: { member: StaffMember }) {
  const update = useUpdateStaff();
  const [name, setName] = useState(member.name ?? '');
  const [error, setError] = useState<string>();
  const save = () => {
    const parsed = createStaffBodySchema.shape.name.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    update.mutate({ id: member.id, body: { name: parsed.data } });
  };
  return (
    <Card>
      <TextField label="নাম" value={name} onChangeText={setName} error={error} maxLength={100} />
      <FormError message={update.isError ? toApiError(update.error).message : null} />
      <Button
        title="নাম সংরক্ষণ করুন"
        variant="outline"
        fullWidth
        disabled={name.trim() === (member.name ?? '')}
        loading={update.isPending}
        onPress={save}
      />
    </Card>
  );
}

interface Change {
  title: string;
  explain: string;
  body: UpdateStaffBody;
  danger: boolean;
}

/** Role and access. Every change asks once more: it decides what the person can open. */
function AccessCard({ member }: { member: StaffMember }) {
  const update = useUpdateStaff();
  const [change, setChange] = useState<Change | null>(null);
  const blocked = member.status === 'BLOCKED';
  const close = () => {
    update.reset();
    setChange(null);
  };
  const confirm = () => {
    if (!change) return;
    update.mutate(
      { id: member.id, body: change.body },
      {
        onSuccess: () => {
          close();
          if (change.body.role === 'CUSTOMER') router.replace('/admin-staff');
        },
      },
    );
  };
  const toRole = (role: StaffRole) => {
    if (role === member.role) return;
    setChange({
      title: `${ROLE_LABELS[role]} করবেন?`,
      explain: `${member.name ?? 'এই স্টাফ'} এখন থেকে ${ROLE_LABELS[role]} হিসেবে কাজ করবেন।`,
      body: { role },
      danger: false,
    });
  };

  return (
    <Card>
      <Text variant="heading">রোল ও অনুমতি</Text>
      <RolePicker value={member.role} onChange={toRole} />
      <Button
        title={blocked ? 'অ্যাকাউন্ট চালু করুন' : 'অ্যাকাউন্ট বন্ধ করুন'}
        variant="outline"
        fullWidth
        onPress={() =>
          setChange({
            title: blocked ? 'অ্যাকাউন্ট চালু করবেন?' : 'অ্যাকাউন্ট বন্ধ করবেন?',
            explain: blocked
              ? 'আবার লগইন করে কাজ করতে পারবেন।'
              : 'সব ফোন ও ব্রাউজার থেকে লগআউট হবেন, আর লগইন করতে পারবেন না।',
            body: { status: blocked ? 'ACTIVE' : 'BLOCKED' },
            danger: !blocked,
          })
        }
      />
      <Button
        title="স্টাফ থেকে সরান"
        variant="outline"
        fullWidth
        onPress={() =>
          setChange({
            title: 'স্টাফ থেকে সরাবেন?',
            explain: 'অ্যাকাউন্টটা থাকবে, তবে সাধারণ গ্রাহক হয়ে যাবে। অফিসের কিছু আর দেখবেন না।',
            body: { role: 'CUSTOMER' },
            danger: true,
          })
        }
      />
      {change ? (
        <ConfirmSheet
          title={change.title}
          confirm="হ্যাঁ, করুন"
          danger={change.danger}
          pending={update.isPending}
          formError={update.isError ? toApiError(update.error).message : null}
          onConfirm={confirm}
          onClose={close}
        >
          <Text>{change.explain}</Text>
        </ConfirmSheet>
      ) : null}
    </Card>
  );
}
