import { zodResolver } from '@hookform/resolvers/zod';
import { SKILL_GROUP_LABELS, SKILL_GROUPS, type AdminSkill, type SkillGroup } from '@/contracts';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { FormTextField, TextField } from '@/components/form/text-field';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { SwitchRow } from '@/components/ui/filter-controls';
import { Text } from '@/components/ui/text';
import { applyApiError } from '@/features/auth/errors';
import { PhotoField } from '@/features/worker-apply/components/photo-field';
import { SKILL_ICONS, SkillIcon } from '@/features/worker-search/components/skill-icon';
import { colors, MIN_TOUCH_SIZE, radius, spacing } from '@/theme';

import { useCreateSkill, useUpdateSkill } from '../hooks';
import {
  changedSkill,
  newSkill,
  newSkillBody,
  skillFormSchema,
  slugFrom,
  toSkillForm,
  type SkillFormData,
  type SkillFormValues,
} from '../schemas';

const FIELDS = [
  'nameBn',
  'nameEn',
  'slug',
  'icon',
  'group',
  'isRemote',
  'commissionRateBps',
  'sortOrder',
] as const;

/** A new work category, or everything but the slug of one that exists. */
export function SkillSheet({
  skill,
  skills,
  group,
  onClose,
}: {
  skill?: AdminSkill;
  skills: readonly AdminSkill[];
  /** The section a new category starts in. */
  group?: SkillGroup;
  onClose: () => void;
}) {
  // As it was when the sheet opened: the list may be read again meanwhile.
  const [saved] = useState(skill);
  const [formError, setFormError] = useState<string | null>(null);
  const create = useCreateSkill();
  const update = useUpdateSkill();
  const pending = create.isPending || update.isPending;
  const form = useForm<SkillFormValues, unknown, SkillFormData>({
    resolver: zodResolver(skillFormSchema),
    defaultValues: saved ? toSkillForm(saved) : newSkill(skills, group),
    mode: 'onTouched',
  });
  const { control } = form;

  const options = {
    onSuccess: onClose,
    onError: (error: unknown) => setFormError(applyApiError(error, FIELDS, form.setError)),
  };
  const submit = form.handleSubmit((data) => {
    setFormError(null);
    if (!saved) {
      create.mutate(newSkillBody(data), options);
      return;
    }
    const body = changedSkill(saved, data);
    if (body) update.mutate({ id: saved.id, body }, options);
    else setFormError('কিছু বদলানো হয়নি।');
  });

  return (
    <BottomSheet
      visible
      title={saved ? 'বিভাগ বদলান' : `নতুন ${SKILL_GROUP_LABELS[group ?? 'MISTRI']} বিভাগ`}
      onClose={() => !pending && onClose()}
      footer={
        <View style={styles.flex}>
          <Button
            title={saved ? 'সংরক্ষণ করুন' : 'বিভাগ যোগ করুন'}
            fullWidth
            loading={pending}
            onPress={() => void submit()}
          />
        </View>
      }
    >
      <FormTextField
        control={control}
        name="nameBn"
        label="বাংলা নাম"
        placeholder="যেমন: প্লাম্বার"
      />
      <Controller
        control={control}
        name="nameEn"
        render={({ field, fieldState }) => (
          <TextField
            label="ইংরেজি নাম"
            placeholder="যেমন: Plumber"
            autoCapitalize="words"
            value={field.value}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            onChangeText={(value) => {
              field.onChange(value);
              // Follows the English name until the admin writes their own.
              if (!saved && !form.getFieldState('slug').isDirty) {
                form.setValue('slug', slugFrom(value), {
                  shouldValidate: form.formState.isSubmitted,
                });
              }
            }}
          />
        )}
      />
      {saved ? (
        <Text variant="caption" color="textMuted">
          লিংকের নাম <Text variant="caption">{saved.slug}</Text>, এটা আর বদলানো যায় না।
        </Text>
      ) : (
        <FormTextField
          control={control}
          name="slug"
          label="লিংকের নাম"
          placeholder="যেমন: plumber"
          autoCapitalize="none"
          hint="ইংরেজি নাম থেকে নিজে তৈরি হয়। একবার যোগ করলে আর বদলানো যায় না।"
        />
      )}
      <Controller
        control={control}
        name="group"
        render={({ field }) => (
          <View style={styles.field}>
            <Text variant="label">কোন সেকশনে</Text>
            <View style={styles.chips}>
              {SKILL_GROUPS.map((value) => (
                <Chip
                  key={value}
                  label={SKILL_GROUP_LABELS[value]}
                  selected={field.value === value}
                  onPress={() => field.onChange(value)}
                />
              ))}
            </View>
          </View>
        )}
      />
      <Controller
        control={control}
        name="isRemote"
        render={({ field }) => (
          <SwitchRow
            label="অনলাইনেও কাজ হয়"
            hint="যেমন সফটওয়্যার বা নকশার কাজ। চালু থাকলে বুকিংয়ে এলাকা লাগবে না।"
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      <Controller
        control={control}
        name="image"
        render={({ field }) => (
          <PhotoField
            label="ছবি (ঐচ্ছিক)"
            hint="চওড়া ছবি ভালো দেখায়। না দিলে আইকন দেখাবে।"
            purpose="SKILL"
            value={field.value ? { key: field.value.key, uri: field.value.url } : null}
            onChange={(photo) => field.onChange(photo ? { key: photo.key, url: photo.uri } : null)}
          />
        )}
      />
      <Controller
        control={control}
        name="icon"
        render={({ field, fieldState }) => (
          <View style={styles.field}>
            <Text variant="label">আইকন</Text>
            <View style={styles.icons}>
              {Object.entries(SKILL_ICONS).map(([name, { label }]) => {
                const selected = field.value === name;
                return (
                  <Pressable
                    key={name}
                    accessibilityRole="radio"
                    accessibilityLabel={label}
                    accessibilityState={{ selected }}
                    onPress={() => field.onChange(name)}
                    style={[styles.icon, selected && styles.iconSelected]}
                  >
                    <SkillIcon
                      name={name}
                      size={20}
                      color={selected ? colors.primaryForeground : colors.primary}
                    />
                  </Pressable>
                );
              })}
            </View>
            {fieldState.error ? (
              <Text variant="caption" color="danger">
                {fieldState.error.message}
              </Text>
            ) : null}
          </View>
        )}
      />
      <FormTextField
        control={control}
        name="commissionRateBps"
        label="কমিশনের হার (%)"
        placeholder="যেমন: ১২.৫"
        keyboardType="decimal-pad"
        hint="খালি রাখলে সেটিংয়ের সাধারণ হার চলবে। নতুন হার শুধু এর পরে নিশ্চিত হওয়া কাজে লাগবে।"
      />
      <FormTextField
        control={control}
        name="sortOrder"
        label="সাজানোর ক্রম"
        keyboardType="number-pad"
        hint="ছোট সংখ্যা তালিকায় আগে দেখায়।"
      />
      <FormError message={formError} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { gap: spacing.sm },
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  icon: {
    width: MIN_TOUCH_SIZE,
    height: MIN_TOUCH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  iconSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
});
