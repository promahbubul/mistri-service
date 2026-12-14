import { formatPhoneLocal, toBanglaDigits, type AuthUser } from '@/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { Camera, ImageIcon } from 'lucide-react-native';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { Avatar } from '@/components/ui/avatar';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { applyApiError } from '@/features/auth/errors';
import { DetailRow } from '@/features/bookings/components/booking-review';
import { toApiError } from '@/lib/api-error';
import { formatDate } from '@/lib/format';
import { useSession } from '@/lib/session';
import { pickPhoto, type PhotoSource } from '@/lib/upload';
import { colors, spacing } from '@/theme';

import { useUpdateName, useUpdatePhoto } from '../hooks';
import { nameFormSchema, type NameFormValues } from '../schemas';

/** "আমার তথ্য": the photo and the name can be changed, the phone number (the login) cannot. */
export function AccountView() {
  const { user } = useSession();
  if (!user) return null;
  return (
    <Screen edges={['top', 'bottom']}>
      <BackButton fallback="/" />
      <Text variant="title" accessibilityRole="header">
        আমার তথ্য
      </Text>
      <PhotoCard user={user} />
      <NameCard name={user.name ?? ''} />
      <Card>
        <DetailRow label="মোবাইল নম্বর" value={toBanglaDigits(formatPhoneLocal(user.phone))} />
        <DetailRow label="অ্যাকাউন্ট খুলেছেন" value={formatDate(user.createdAt)} />
        <Text variant="caption" color="textMuted">
          নম্বর বদলাতে বা অ্যাকাউন্ট মুছতে চাইলে সাপোর্টে যোগাযোগ করুন।
        </Text>
      </Card>
    </Screen>
  );
}

function PhotoCard({ user }: { user: AuthUser }) {
  const update = useUpdatePhoto();
  const [pickError, setPickError] = useState<string | null>(null);
  const choose = async (source: PhotoSource) => {
    setPickError(null);
    update.reset();
    try {
      const asset = await pickPhoto(source);
      if (asset) update.mutate(asset);
    } catch (error) {
      setPickError(toApiError(error).message);
    }
  };
  return (
    <Card>
      <View style={styles.photo}>
        <Avatar uri={user.avatarUrl} name={user.name ?? ''} size={96} />
        <View style={styles.buttons}>
          <Button
            title="ছবি তুলুন"
            variant="outline"
            fullWidth
            loading={update.isPending}
            icon={<Camera size={18} color={colors.text} />}
            onPress={() => void choose('camera')}
          />
          <Button
            title="গ্যালারি থেকে দিন"
            variant="outline"
            fullWidth
            disabled={update.isPending}
            icon={<ImageIcon size={18} color={colors.text} />}
            onPress={() => void choose('library')}
          />
        </View>
      </View>
      <FormError message={pickError ?? (update.error ? toApiError(update.error).message : null)} />
      {update.isSuccess ? <Saved>ছবি বদলানো হয়েছে</Saved> : null}
    </Card>
  );
}

function NameCard({ name }: { name: string }) {
  const update = useUpdateName();
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, setError, reset, formState } = useForm<NameFormValues>({
    resolver: zodResolver(nameFormSchema),
    defaultValues: { name },
  });
  const submit = handleSubmit((values) => {
    setFormError(null);
    update.mutate(values, {
      onSuccess: () => reset(values),
      onError: (error) => setFormError(applyApiError(error, ['name'], setError)),
    });
  });
  return (
    <Card>
      <FormTextField control={control} name="name" label="আপনার নাম" autoComplete="name" />
      <FormError message={formError} />
      {update.isSuccess && !formState.isDirty ? <Saved>নাম বদলানো হয়েছে</Saved> : null}
      <Button
        title="নাম সংরক্ষণ করুন"
        fullWidth
        loading={update.isPending}
        disabled={!formState.isDirty}
        onPress={() => void submit()}
      />
    </Card>
  );
}

function Saved({ children }: { children: string }) {
  return (
    <Text variant="label" color="primary" accessibilityLiveRegion="polite">
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  photo: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  buttons: { flex: 1, gap: spacing.sm },
});
