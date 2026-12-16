import { zodResolver } from '@hookform/resolvers/zod';
import type { MyWorkerProfile } from '@/contracts';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { DetailsStep } from '@/features/worker-apply/components/details-step';
import { WorkStep } from '@/features/worker-apply/components/work-step';
import {
  formFieldOfApiPath,
  profileFormFromProfile,
  profileFormSchema,
  toUpdateBody,
  type ProfileFormData,
  type ProfileFormValues,
} from '@/features/worker-apply/schemas';
import { useMyWorkerProfile } from '@/features/worker-dashboard/hooks';
import { toApiError } from '@/lib/api-error';
import { colors, spacing } from '@/theme';

import { useUpdateWorkerProfile } from '../hooks';

const PROFILE_FIELDS = new Set<string>(Object.keys(profileFormSchema.shape));

function EditForm({ worker }: { worker: MyWorkerProfile }) {
  const update = useUpdateWorkerProfile();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    setError,
    subscribe,
    getFieldState,
    trigger,
    getValues,
    setValue,
  } = useForm<ProfileFormValues, unknown, ProfileFormData>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: profileFormFromProfile(worker),
    mode: 'onTouched',
  });

  // A field that shows a message is checked again on every change (see the apply wizard).
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ name }) => {
          const field = name as keyof ProfileFormValues | undefined;
          if (field && getFieldState(field).error) void trigger(field);
        },
      }),
    [subscribe, getFieldState, trigger],
  );

  const onValid = (data: ProfileFormData) => {
    setFormError(null);
    update.mutate(toUpdateBody(data), {
      onSuccess: () => (router.canGoBack() ? router.back() : router.replace('/my-work')),
      onError: (error) => {
        const apiError = toApiError(error);
        let placed = false;
        for (const [path, message] of Object.entries(apiError.fieldErrors())) {
          const field = formFieldOfApiPath(path);
          if (field && PROFILE_FIELDS.has(field)) {
            setError(field as keyof ProfileFormValues, { type: 'server', message });
            placed = true;
          }
        }
        if (!placed) setFormError(apiError.message);
      },
    });
  };
  const save = () => void handleSubmit(onValid)();
  /** Engineer details can be edited, but only an application (with the certificate) adds them. */
  const syncEngineer = (chosen: boolean) => {
    const current = getValues('engineer');
    if (chosen && !current && worker.engineer) {
      setValue('engineer', profileFormFromProfile(worker).engineer);
    }
    if (!chosen && current) setValue('engineer', null);
  };

  return (
    <>
      <FormError message={formError} />
      <WorkStep
        control={control}
        onEngineerChosen={syncEngineer}
        canAddEngineer={Boolean(worker.engineer)}
      />
      <DetailsStep control={control} />
      <Button title="সংরক্ষণ করুন" fullWidth loading={update.isPending} onPress={save} />
    </>
  );
}

/** Change skills, areas, price and text. No new review is needed; the NID cannot change here. */
export function ProfileEditView() {
  const profile = useMyWorkerProfile();
  return (
    <Screen edges={['top', 'bottom']}>
      <BackButton fallback="/my-work" />
      <Text variant="title">তথ্য বদলান</Text>
      {profile.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loading} />
      ) : profile.isError ? (
        <ErrorState
          message={toApiError(profile.error).message}
          onRetry={() => void profile.refetch()}
          retrying={profile.isRefetching}
        />
      ) : (
        <EditForm worker={profile.data} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: spacing.xl },
});
