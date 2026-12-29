import { zodResolver } from '@hookform/resolvers/zod';
import {
  PRODUCT_IMAGES_MAX,
  PRODUCT_SKILLS_MAX,
  PRODUCT_UNITS,
  PRODUCT_UNIT_LABELS,
  type AdminProduct,
  type Store,
} from '@/contracts';
import { router } from 'expo-router';
import { Package } from 'lucide-react-native';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { AppBar } from '@/components/ui/app-bar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { SwitchRow } from '@/components/ui/filter-controls';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { useStores } from '@/features/admin-stores/hooks';
import { PhotoListField } from '@/features/bookings/components/photo-list-field';
import { useSkills } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';
import { useSession } from '@/lib/session';
import { colors, spacing } from '@/theme';

import { useCachedAdminProduct, useCreateProduct, useUpdateProduct } from '../hooks';
import {
  NEW_PRODUCT,
  changedProduct,
  formField,
  productFormSchema,
  toFormValues,
  toProductBody,
  type ProductFormData,
  type ProductFormValues,
} from '../schemas';

const BACK = '/admin-products';

/** A new product (`id` "new") or one from the list, to change. */
export function AdminProductFormView({ id }: { id: string }) {
  const saved = useCachedAdminProduct(id);
  if (id !== 'new' && !saved) {
    // Opened without the list behind it (an old link): there is no GET for one product.
    return (
      <Screen scroll={false}>
        <AppBar fallback={BACK} />
        <EmptyState
          icon={Package}
          title="পণ্যটা পাওয়া যায়নি"
          description="পণ্যের তালিকা থেকে আবার খুলুন।"
          actionLabel="পণ্যের তালিকা"
          onAction={() => router.replace(BACK)}
        />
      </Screen>
    );
  }
  return <ProductFormLoader saved={saved} />;
}

/** The store list comes first: a new product starts in our own store. */
function ProductFormLoader({ saved }: { saved: AdminProduct | undefined }) {
  const stores = useStores();
  const isAdmin = useSession().role === 'ADMIN';
  if (stores.isPending) {
    return (
      <Screen scroll={false}>
        <AppBar fallback={BACK} />
        <ActivityIndicator color={colors.primary} accessibilityLabel="দোকান আনা হচ্ছে" />
      </Screen>
    );
  }
  if (!stores.data) {
    return (
      <Screen scroll={false}>
        <AppBar fallback={BACK} />
        <ErrorState
          message={toApiError(stores.error).message}
          onRetry={() => void stores.refetch()}
          retrying={stores.isRefetching}
        />
      </Screen>
    );
  }
  return <ProductForm saved={saved} stores={stores.data} isAdmin={isAdmin} />;
}

function ProductForm({
  saved,
  stores,
  isAdmin,
}: {
  saved: AdminProduct | undefined;
  stores: readonly Store[];
  isAdmin: boolean;
}) {
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const skills = useSkills();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ProductFormValues, unknown, ProductFormData>({
    resolver: zodResolver(productFormSchema),
    defaultValues: saved
      ? toFormValues(saved)
      : { ...NEW_PRODUCT, storeId: String(stores.find((store) => store.isOwn)?.id ?? '') },
    mode: 'onTouched',
  });
  const { control, formState } = form;
  const pending = create.isPending || update.isPending;
  // Open stores, and the product's own store even if it was switched off since.
  const choices = stores.filter((store) => store.isActive || store.id === saved?.store.id);

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace(BACK);
  };
  const options = {
    onSuccess: leave,
    onError: (error: unknown) => {
      const apiError = toApiError(error);
      let placed = false;
      for (const [path, message] of Object.entries(apiError.fieldErrors())) {
        const field = formField(path);
        if (!field) continue;
        form.setError(field, { type: 'server', message });
        placed = true;
      }
      if (!placed) setFormError(apiError.message);
    },
  };
  const submit = form.handleSubmit((data) => {
    setFormError(null);
    const body = toProductBody(data, isAdmin);
    if (!saved) {
      create.mutate(body, options);
      return;
    }
    const change = changedProduct(saved, body);
    if (change) update.mutate({ id: saved.id, body: change }, options);
    else setFormError('কিছু বদলানো হয়নি।');
  });

  return (
    <View style={styles.fill}>
      <Screen>
        <AppBar fallback={BACK} title={saved ? 'পণ্য বদলান' : 'নতুন পণ্য'} />
        <Card>
          <FormTextField
            control={control}
            name="nameBn"
            label="পণ্যের নাম"
            placeholder="যেমন: ইলেকট্রিক তার ১.৫ মিমি"
          />
          <FormTextField
            control={control}
            name="description"
            label="বিবরণ (ইচ্ছা হলে)"
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </Card>
        <Card>
          <Controller
            control={control}
            name="storeId"
            render={({ field, fieldState }) => (
              <View style={styles.field}>
                <Text variant="label">কোন দোকানের পণ্য</Text>
                <View style={styles.wrap}>
                  {choices.map((store) => (
                    <Chip
                      key={store.id}
                      label={store.nameBn}
                      selected={field.value === String(store.id)}
                      onPress={() => field.onChange(String(store.id))}
                    />
                  ))}
                </View>
                <Text variant="caption" color="textMuted">
                  ক্রেতারা দোকানের নাম দেখবেন না।
                </Text>
                {fieldState.error?.message ? (
                  <Text variant="caption" color="danger">
                    {fieldState.error.message}
                  </Text>
                ) : null}
              </View>
            )}
          />
        </Card>
        <Card>
          <Controller
            control={control}
            name="unit"
            render={({ field }) => (
              <View style={styles.field}>
                <Text variant="label">একক</Text>
                <View style={styles.wrap}>
                  {PRODUCT_UNITS.map((unit) => (
                    <Chip
                      key={unit}
                      label={PRODUCT_UNIT_LABELS[unit]}
                      selected={field.value === unit}
                      onPress={() => field.onChange(unit)}
                    />
                  ))}
                </View>
              </View>
            )}
          />
          <FormTextField
            control={control}
            name="price"
            label="এক এককের দাম (টাকা)"
            placeholder="যেমন: ৩৫"
            keyboardType="decimal-pad"
          />
          {isAdmin ? (
            <FormTextField
              control={control}
              name="costPrice"
              label="এক এককের কেনা দাম (টাকা, ইচ্ছা হলে)"
              placeholder="যেমন: ২৮"
              hint="লাভের হিসাবে লাগে। শুধু অ্যাডমিন দেখেন।"
              keyboardType="decimal-pad"
            />
          ) : null}
          <FormTextField
            control={control}
            name="stock"
            label="স্টক"
            placeholder="যেমন: ১০০"
            keyboardType="number-pad"
          />
          <FormTextField
            control={control}
            name="sortOrder"
            label="সাজানোর ক্রম"
            hint="ছোট সংখ্যা শপে আগে দেখায়।"
            keyboardType="number-pad"
          />
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <SwitchRow
                label="শপে দেখাবে"
                hint="বন্ধ রাখলে ক্রেতারা পণ্যটা দেখবেন না।"
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
        </Card>
        <Card>
          <Controller
            control={control}
            name="skillIds"
            render={({ field, fieldState }) => (
              <View style={styles.field}>
                <Text variant="label">কাজের বিভাগ (এক বা একাধিক)</Text>
                {skills.isPending ? (
                  <ActivityIndicator color={colors.primary} accessibilityLabel="বিভাগ আনা হচ্ছে" />
                ) : !skills.data ? (
                  <ErrorState
                    message={toApiError(skills.error).message}
                    onRetry={() => void skills.refetch()}
                    retrying={skills.isRefetching}
                  />
                ) : (
                  <View style={styles.wrap}>
                    {skills.data.map((skill) => {
                      const selected = field.value.includes(skill.id);
                      return (
                        <Chip
                          key={skill.id}
                          label={skill.nameBn}
                          selected={selected}
                          disabled={!selected && field.value.length >= PRODUCT_SKILLS_MAX}
                          onPress={() => {
                            field.onChange(
                              selected
                                ? field.value.filter((value) => value !== skill.id)
                                : [...field.value, skill.id],
                            );
                            if (fieldState.error) void form.trigger('skillIds');
                          }}
                        />
                      );
                    })}
                  </View>
                )}
                {fieldState.error?.message ? (
                  <Text variant="caption" color="danger">
                    {fieldState.error.message}
                  </Text>
                ) : null}
              </View>
            )}
          />
        </Card>
        <Card>
          <Controller
            control={control}
            name="images"
            render={({ field, fieldState }) => (
              <PhotoListField
                label="ছবি"
                hint="প্রথম ছবিটা শপের কার্ডে দেখায়।"
                purpose="PRODUCT"
                value={field.value}
                onChange={(images) => {
                  field.onChange(images);
                  if (fieldState.error) void form.trigger('images');
                }}
                max={PRODUCT_IMAGES_MAX}
                error={fieldState.error?.message}
              />
            )}
          />
        </Card>
      </Screen>
      <SafeAreaView edges={['bottom']} style={styles.bar}>
        <FormError message={formError} />
        <Button
          title={saved ? 'সংরক্ষণ করুন' : 'পণ্য যোগ করুন'}
          fullWidth
          loading={pending}
          disabled={formState.isSubmitting}
          onPress={() => void submit()}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  field: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  bar: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
