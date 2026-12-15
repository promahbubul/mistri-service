import { zodResolver } from '@hookform/resolvers/zod';
import {
  AREA_PARENT_TYPES,
  AREA_TYPE_LABELS,
  AREA_TYPES,
  type AdminArea,
  type UpdateAreaBody,
} from '@/contracts';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { OptionRow, SheetSection } from '@/components/ui/filter-controls';
import { Text } from '@/components/ui/text';
import { applyApiError } from '@/features/auth/errors';
import { spacing } from '@/theme';

import { parentChoices } from '../areas';
import { useCreateArea, useUpdateArea } from '../hooks';
import { areaFormSchema, type AreaFormData, type AreaFormValues } from '../schemas';

/** A new area, or the names of one that exists: its type and place are fixed. */
export function AreaSheet({
  area,
  areas,
  onClose,
}: {
  area?: AdminArea;
  areas: readonly AdminArea[];
  onClose: () => void;
}) {
  const [saved] = useState(area);
  const [formError, setFormError] = useState<string | null>(null);
  const create = useCreateArea();
  const update = useUpdateArea();
  const pending = create.isPending || update.isPending;
  const form = useForm<AreaFormValues, unknown, AreaFormData>({
    resolver: zodResolver(areaFormSchema),
    defaultValues: {
      type: saved?.type ?? 'WARD',
      parentId: saved?.parentId ? String(saved.parentId) : '',
      nameBn: saved?.nameBn ?? '',
      nameEn: saved?.nameEn ?? '',
    },
    mode: 'onTouched',
  });
  const { control } = form;
  const type = useWatch({ control, name: 'type' });
  const parents = parentChoices(areas, type);

  const options = {
    onSuccess: onClose,
    onError: (error: unknown) =>
      setFormError(applyApiError(error, ['nameBn', 'nameEn', 'parentId', 'type'], form.setError)),
  };
  const submit = form.handleSubmit((data) => {
    setFormError(null);
    if (!saved) {
      create.mutate(data, options);
      return;
    }
    const body: UpdateAreaBody = {
      ...(data.nameBn !== saved.nameBn && { nameBn: data.nameBn }),
      ...(data.nameEn !== saved.nameEn && { nameEn: data.nameEn }),
    };
    if (Object.keys(body).length > 0) update.mutate({ id: saved.id, body }, options);
    else setFormError('কিছু বদলানো হয়নি।');
  });

  return (
    <BottomSheet
      visible
      title={saved ? 'এলাকার নাম বদলান' : 'নতুন এলাকা'}
      onClose={() => !pending && onClose()}
      footer={
        <View style={styles.flex}>
          <Button
            title={saved ? 'সংরক্ষণ করুন' : 'এলাকা যোগ করুন'}
            fullWidth
            loading={pending}
            onPress={() => void submit()}
          />
        </View>
      }
    >
      {saved ? null : (
        <View style={styles.field}>
          <Text variant="label">ধরন</Text>
          <View style={styles.wrap}>
            {AREA_TYPES.map((value) => (
              <Chip
                key={value}
                label={AREA_TYPE_LABELS[value]}
                selected={type === value}
                onPress={() => {
                  form.setValue('type', value);
                  // The chosen one may not be allowed around the new type.
                  form.setValue('parentId', '');
                  form.clearErrors('parentId');
                }}
              />
            ))}
          </View>
        </View>
      )}
      {!saved && AREA_PARENT_TYPES[type].length > 0 ? (
        <Controller
          control={control}
          name="parentId"
          render={({ field, fieldState }) => (
            <View style={styles.field}>
              <SheetSection title="কোন এলাকার ভেতরে">
                {parents.map(({ id, label }) => (
                  <OptionRow
                    key={id}
                    label={label}
                    selected={field.value === String(id)}
                    onPress={() => field.onChange(String(id))}
                  />
                ))}
              </SheetSection>
              <Text variant="caption" color={fieldState.error ? 'danger' : 'textMuted'}>
                {fieldState.error?.message ?? 'ধরন আর এটা পরে বদলানো যায় না।'}
              </Text>
            </View>
          )}
        />
      ) : null}
      <FormTextField
        control={control}
        name="nameBn"
        label="বাংলা নাম"
        placeholder="যেমন: ওয়ার্ড ৩"
      />
      <FormTextField
        control={control}
        name="nameEn"
        label="ইংরেজি নাম (ইচ্ছা হলে)"
        placeholder="যেমন: Ward 3"
      />
      <FormError message={formError} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
