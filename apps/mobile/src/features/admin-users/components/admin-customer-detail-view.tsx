import {
  USER_STATUS_LABELS,
  adminUpdateCustomerBodySchema,
  formatPhoneLocal,
  toBanglaDigits,
  type AdminCustomer,
} from '@/contracts';
import { Pencil, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { ConfirmSheet } from '@/components/confirm-sheet';
import { DetailScreen } from '@/components/detail-screen';
import { FormError } from '@/components/form/form-error';
import { TextField } from '@/components/form/text-field';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { DetailRow } from '@/features/bookings/components/booking-review';
import { PhotoField } from '@/features/worker-apply/components/photo-field';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';
import { toAsciiDigits } from '@/lib/search';
import { useSession } from '@/lib/session';
import type { UploadedPhoto } from '@/lib/upload';
import { colors, spacing } from '@/theme';

import { useAdminCustomer, useUpdateCustomer } from '../hooks';

import { ResetPasswordCard } from './reset-password-card';

/** One customer: call, correct the name, photo and phone, block, reset the password. */
export function AdminCustomerDetailView({ id }: { id: string }) {
  const customer = useAdminCustomer(id);
  return (
    <DetailScreen back="/admin-customers" query={customer} missing="এই গ্রাহককে পাওয়া যায়নি।">
      {(data) => (
        <>
          <Profile customer={data} />
          {/* A deleted account keeps its records only; nothing about it can be changed. */}
          {data.status === 'DELETED' ? null : (
            <>
              <StatusCard customer={data} />
              <ResetPasswordCard userId={data.id} name={data.name} phone={data.phone} />
            </>
          )}
        </>
      )}
    </DetailScreen>
  );
}

function Profile({ customer }: { customer: AdminCustomer }) {
  const [editing, setEditing] = useState(false);
  if (editing) return <EditCard customer={customer} onDone={() => setEditing(false)} />;
  return (
    <Card>
      <View style={styles.person}>
        <Avatar uri={customer.avatarUrl} name={customer.name ?? '?'} size={64} />
        <View style={styles.personText}>
          <Text variant="title">{customer.name ?? 'নাম দেওয়া নেই'}</Text>
          <Badge
            label={USER_STATUS_LABELS[customer.status]}
            tone={customer.status === 'ACTIVE' ? 'success' : 'danger'}
          />
        </View>
      </View>
      <DetailRow
        label="বুকিং ও অর্ডার"
        value={`${toBanglaDigits(customer.bookingCount)}টি বুকিং · ${toBanglaDigits(customer.orderCount)}টি অর্ডার`}
      />
      <DetailRow label="যোগ দিয়েছেন" value={formatDate(customer.createdAt)} />
      <DetailRow
        label="শেষ লগইন"
        value={customer.lastLoginAt ? formatDate(customer.lastLoginAt) : 'কখনো না'}
      />
      {customer.status === 'DELETED' ? null : (
        <>
          <Button
            title={formatPhoneLocal(customer.phone)}
            variant="outline"
            fullWidth
            icon={<Phone size={16} color={colors.text} />}
            onPress={() => void Linking.openURL(`tel:${customer.phone}`)}
          />
          <Button
            title="তথ্য বদলান"
            variant="outline"
            fullWidth
            icon={<Pencil size={16} color={colors.text} />}
            onPress={() => setEditing(true)}
          />
        </>
      )}
    </Card>
  );
}

function EditCard({ customer, onDone }: { customer: AdminCustomer; onDone: () => void }) {
  const { role } = useSession();
  // The phone is the login: the api lets only an ADMIN change it.
  const canPhone = role === 'ADMIN';
  const update = useUpdateCustomer();
  const [name, setName] = useState(customer.name ?? '');
  const [phone, setPhone] = useState(formatPhoneLocal(customer.phone));
  const [photo, setPhoto] = useState<UploadedPhoto | null>(null);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);

  /** Messages at their fields; what has no field here goes next to the button. */
  const showErrors = (found: Record<string, string>, message: string) => {
    setErrors(found);
    const placed = found.name ?? found.avatarKey ?? (canPhone ? found.phone : undefined);
    setFormError(placed ? null : message);
  };

  const save = () => {
    const typedPhone = toAsciiDigits(phone);
    const samePhone = typedPhone === formatPhoneLocal(customer.phone);
    const parsed = adminUpdateCustomerBodySchema.safeParse({
      name: name.trim() === (customer.name ?? '') ? undefined : name,
      phone: !canPhone || samePhone ? undefined : typedPhone,
      avatarKey: photo?.key,
    });
    if (!parsed.success) {
      const { issues } = parsed.error;
      showErrors(
        Object.fromEntries(issues.map((issue) => [issue.path.join('.'), issue.message])),
        issues[0]?.message ?? 'সঠিক তথ্য দিন',
      );
      return;
    }
    setErrors({});
    setFormError(null);
    update.mutate(
      { id: customer.id, body: parsed.data },
      {
        onSuccess: onDone,
        onError: (error) => {
          const apiError = toApiError(error);
          showErrors(apiError.fieldErrors(), apiError.message);
        },
      },
    );
  };

  return (
    <Card>
      <Text variant="heading">তথ্য বদলান</Text>
      <PhotoField
        label="ছবি"
        purpose="AVATAR"
        shape="square"
        currentUrl={customer.avatarUrl}
        value={photo}
        onChange={setPhoto}
        error={errors.avatarKey}
      />
      <TextField
        label="নাম"
        maxLength={100}
        value={name}
        onChangeText={setName}
        error={errors.name}
      />
      {canPhone ? (
        <TextField
          label="মোবাইল নম্বর"
          hint="বদলালে নতুন নম্বর দিয়ে আবার লগইন করতে হবে"
          keyboardType="phone-pad"
          maxLength={20}
          value={phone}
          onChangeText={setPhone}
          error={errors.phone}
        />
      ) : null}
      <FormError message={formError} />
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            title="বাতিল"
            variant="outline"
            fullWidth
            disabled={update.isPending}
            onPress={onDone}
          />
        </View>
        <View style={styles.flex}>
          <Button title="সংরক্ষণ করুন" fullWidth loading={update.isPending} onPress={save} />
        </View>
      </View>
    </Card>
  );
}

function StatusCard({ customer }: { customer: AdminCustomer }) {
  const update = useUpdateCustomer();
  const [asking, setAsking] = useState(false);
  const blocked = customer.status === 'BLOCKED';
  const close = () => {
    update.reset();
    setAsking(false);
  };
  return (
    <Card>
      <Text variant="heading">অ্যাকাউন্টের অবস্থা</Text>
      <Text color="textMuted">
        {blocked
          ? 'অ্যাকাউন্টটা বন্ধ, গ্রাহক লগইন করতে পারছেন না।'
          : 'বন্ধ করলে গ্রাহক সব ফোন থেকে লগআউট হবেন, আর লগইন করতে পারবেন না।'}
      </Text>
      <Button
        title={blocked ? 'অ্যাকাউন্ট চালু করুন' : 'অ্যাকাউন্ট বন্ধ করুন'}
        variant="outline"
        fullWidth
        onPress={() => setAsking(true)}
      />
      {asking ? (
        <ConfirmSheet
          title={blocked ? 'অ্যাকাউন্ট চালু করবেন?' : 'অ্যাকাউন্ট বন্ধ করবেন?'}
          confirm={blocked ? 'হ্যাঁ, চালু করুন' : 'হ্যাঁ, বন্ধ করুন'}
          danger={!blocked}
          pending={update.isPending}
          formError={update.isError ? toApiError(update.error).message : null}
          onConfirm={() =>
            update.mutate(
              { id: customer.id, body: { status: blocked ? 'ACTIVE' : 'BLOCKED' } },
              { onSuccess: close },
            )
          }
          onClose={close}
        >
          <Text>
            {blocked
              ? 'গ্রাহক আবার লগইন করে বুকিং আর অর্ডার দিতে পারবেন।'
              : 'গ্রাহক আর লগইন করতে পারবেন না। পরে এখান থেকেই আবার চালু করা যাবে।'}
          </Text>
        </ConfirmSheet>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  personText: { flex: 1, gap: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
