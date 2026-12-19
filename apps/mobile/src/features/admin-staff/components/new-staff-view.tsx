import { zodResolver } from '@hookform/resolvers/zod';
import {
  ROLE_LABELS,
  createStaffBodySchema,
  formatPhoneLocal,
  passwordSchema,
  type CreateStaffBody,
  type CreateStaffResponse,
} from '@/contracts';
import { router } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { applyApiError } from '@/features/auth/errors';
import { toAsciiDigits } from '@/lib/search';
import { colors, radius, spacing } from '@/theme';

import { useCreateStaff } from '../hooks';

import { RolePicker } from './role-picker';

/** An empty password is left out: the api makes one up for a new number. */
const formSchema = createStaffBodySchema.extend({
  phone: z.string().transform(toAsciiDigits).pipe(createStaffBodySchema.shape.phone),
  password: z
    .string()
    .transform((value) => value || undefined)
    .pipe(passwordSchema.optional()),
});
type FormValues = z.input<typeof formSchema>;

/** A new admin or manager. A customer's number makes that customer the staff member. */
export function NewStaffView() {
  const [created, setCreated] = useState<CreateStaffResponse | null>(null);
  return (
    <Screen edges={['top', 'bottom']}>
      <BackButton fallback="/admin-staff" />
      <Text variant="title">নতুন স্টাফ</Text>
      {created ? <Created created={created} /> : <AddForm onCreated={setCreated} />}
    </Screen>
  );
}

function AddForm({ onCreated }: { onCreated: (created: CreateStaffResponse) => void }) {
  const create = useCreateStaff();
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, setError } = useForm<FormValues, unknown, CreateStaffBody>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: '', phone: '', role: 'MANAGER', password: '' },
    mode: 'onTouched',
  });
  const submit = handleSubmit((body) => {
    setFormError(null);
    create.mutate(body, {
      onSuccess: onCreated,
      onError: (error) =>
        setFormError(applyApiError(error, ['name', 'phone', 'role', 'password'], setError)),
    });
  });
  return (
    <Card>
      <Text color="textMuted">নম্বরটা কোনো গ্রাহকের হলে তিনিই স্টাফ হবেন।</Text>
      <FormTextField control={control} name="name" label="নাম" maxLength={100} />
      <FormTextField
        control={control}
        name="phone"
        label="মোবাইল নম্বর"
        placeholder="01XXXXXXXXX"
        keyboardType="phone-pad"
        maxLength={20}
      />
      <Controller
        control={control}
        name="role"
        render={({ field }) => <RolePicker value={field.value} onChange={field.onChange} />}
      />
      <FormTextField
        control={control}
        name="password"
        label="পাসওয়ার্ড (ঐচ্ছিক)"
        hint="খালি রাখলে নতুন নম্বরে একটা অস্থায়ী পাসওয়ার্ড বানানো হবে, গ্রাহকের নিজেরটা থাকবে। প্রথম লগইনে বদলাতে হবে।"
        secure
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
      />
      <FormError message={formError} />
      <Button
        title="স্টাফ যোগ করুন"
        fullWidth
        loading={create.isPending}
        onPress={() => void submit()}
      />
    </Card>
  );
}

function Created({ created: { staff, temporaryPassword } }: { created: CreateStaffResponse }) {
  return (
    <Card>
      <Text>{`${staff.name ?? 'স্টাফ'} (${formatPhoneLocal(staff.phone)}) এখন ${ROLE_LABELS[staff.role]}।`}</Text>
      {temporaryPassword ? (
        <>
          <View style={styles.password}>
            <Text variant="caption" color="textMuted">
              পাসওয়ার্ড
            </Text>
            <Text variant="title" selectable>
              {temporaryPassword}
            </Text>
          </View>
          <Text color="textMuted">
            এটা একবারই দেখা যাবে, এখনই জানিয়ে দিন। প্রথম লগইনে নতুন পাসওয়ার্ড বানাতে হবে।
          </Text>
        </>
      ) : (
        <Text color="textMuted">
          আগের অ্যাকাউন্ট, তাই পাসওয়ার্ড বদলায়নি। নতুন করে লগইন করলে স্টাফ মেনু দেখবেন।
        </Text>
      )}
      <Button
        title="হয়ে গেছে"
        fullWidth
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/admin-staff'))}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  password: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
});
