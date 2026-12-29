import { zodResolver } from '@hookform/resolvers/zod';
import type { CreateStoreData, Store } from '@/contracts';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { SwitchRow } from '@/components/ui/filter-controls';
import { Text } from '@/components/ui/text';
import { applyApiError } from '@/features/auth/errors';
import { toApiError } from '@/lib/api-error';
import { colors } from '@/theme';

import { useCreateStore, useDeleteStore, useUpdateStore } from '../hooks';
import {
  changedStore,
  NEW_STORE,
  storeFormSchema,
  toStoreFormValues,
  type StoreFormValues,
} from '../schemas';

const TEXT_FIELDS = ['nameBn', 'ownerName', 'phone', 'address', 'note'] as const;

/**
 * A new store, or every field of one that exists. Our own store can be neither switched off nor
 * deleted; another store can be deleted only while it has no products or orders (the api says).
 */
export function StoreSheet({ store, onClose }: { store?: Store; onClose: () => void }) {
  // As it was when the sheet opened: the list may be read again meanwhile.
  const [saved] = useState(store);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const create = useCreateStore();
  const update = useUpdateStore();
  const remove = useDeleteStore();
  const pending = create.isPending || update.isPending || remove.isPending;
  const form = useForm<StoreFormValues, unknown, CreateStoreData>({
    resolver: zodResolver(storeFormSchema),
    defaultValues: saved ? toStoreFormValues(saved) : NEW_STORE,
    mode: 'onTouched',
  });
  const { control } = form;

  const options = {
    onSuccess: onClose,
    onError: (error: unknown) => setFormError(applyApiError(error, TEXT_FIELDS, form.setError)),
  };
  const submit = form.handleSubmit((data) => {
    setFormError(null);
    if (!saved) {
      create.mutate(data, options);
      return;
    }
    const change = changedStore(saved, data);
    if (change) update.mutate({ id: saved.id, body: change }, options);
    else setFormError('কিছু বদলানো হয়নি।');
  });

  if (saved && confirmDelete) {
    return (
      <BottomSheet
        visible
        title={`${saved.nameBn} মুছবেন?`}
        onClose={() => !pending && setConfirmDelete(false)}
        footer={
          <View style={styles.flex}>
            <Button
              title="হ্যাঁ, মুছুন"
              variant="danger"
              fullWidth
              loading={remove.isPending}
              onPress={() => remove.mutate(saved.id, { onSuccess: onClose })}
            />
          </View>
        }
      >
        <Text>
          দোকানটা আর ফেরত আনা যাবে না। যে দোকানের পণ্য বা অর্ডার আছে সেটা মোছা যায় না, সেটা বন্ধ রাখুন।
        </Text>
        <FormError message={remove.isError ? toApiError(remove.error).message : null} />
      </BottomSheet>
    );
  }

  return (
    <BottomSheet
      visible
      title={saved ? 'দোকান বদলান' : 'নতুন দোকান'}
      onClose={() => !pending && onClose()}
      footer={
        <View style={styles.flex}>
          <Button
            title={saved ? 'সংরক্ষণ করুন' : 'দোকান যোগ করুন'}
            fullWidth
            loading={create.isPending || update.isPending}
            disabled={pending}
            onPress={() => void submit()}
          />
        </View>
      }
    >
      <FormTextField
        control={control}
        name="nameBn"
        label="দোকানের নাম"
        placeholder="যেমন: রহিম হার্ডওয়্যার"
      />
      <FormTextField control={control} name="ownerName" label="মালিকের নাম (ইচ্ছা হলে)" />
      <FormTextField
        control={control}
        name="phone"
        label="ফোন (ইচ্ছা হলে)"
        placeholder="01XXXXXXXXX"
        keyboardType="phone-pad"
        autoComplete="off"
      />
      <FormTextField
        control={control}
        name="address"
        label="ঠিকানা (ইচ্ছা হলে)"
        placeholder="যেমন: ফুলবাড়িয়া বাজার"
      />
      <FormTextField control={control} name="note" label="নোট (ইচ্ছা হলে)" />
      {saved?.isOwn ? (
        <Text variant="caption" color="textMuted">
          নিজের দোকান সবসময় চালু থাকে, মোছাও যায় না।
        </Text>
      ) : (
        <Controller
          control={control}
          name="isActive"
          render={({ field }) => (
            <SwitchRow
              label="চালু"
              hint="বন্ধ রাখলে নতুন পণ্যে এই দোকান বাছা যাবে না। আগের পণ্য আর হিসাব থেকে যাবে।"
              value={field.value !== false}
              onChange={field.onChange}
            />
          )}
        />
      )}
      <FormError message={formError} />
      {saved && !saved.isOwn ? (
        <Button
          title="দোকান মুছুন"
          variant="outline"
          icon={<Trash2 size={18} color={colors.danger} />}
          disabled={pending}
          onPress={() => {
            remove.reset();
            setConfirmDelete(true);
          }}
        />
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
