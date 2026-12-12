import { zodResolver } from '@hookform/resolvers/zod';
import { BOOKING_MAX_PHOTOS, type Skill } from '@mistri/shared';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ErrorState } from '@/components/ui/error-state';
import { Text } from '@/components/ui/text';
import { StepProgress } from '@/features/worker-apply/components/step-progress';
import { AreaPicker } from '@/features/worker-search/components/area-picker';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { useAreas, useSkills, useWorkerProfile } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';
import { colors, spacing } from '@/theme';

import { useCreateBooking } from '../hooks';
import {
  bookingFormSchema,
  emptyBookingForm,
  formFieldOf,
  toCreateBody,
  type BookingControl,
  type BookingField,
  type BookingFormData,
  type BookingFormValues,
} from '../schemas';

import { BookingReview } from './booking-review';
import { PhotoListField } from './photo-list-field';
import { SchedulePicker } from './schedule-picker';

/** A double tap on "পরের ধাপ" must not land on "বুকিং দিন" and skip the review. */
const SUBMIT_GUARD_MS = 700;

export interface BookingFormStart {
  skillId?: number;
  areaId?: number;
  /** From a worker's profile: "আমি এই মিস্ত্রীকে চাই". */
  workerId?: string;
}

/** "মিস্ত্রী বুক করুন": the form, then everything on one screen before it is sent. */
export function BookingFormView({ start }: { start: BookingFormStart }) {
  const create = useCreateBooking();
  const [step, setStep] = useState<0 | 1>(0);
  const [formError, setFormError] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const reviewOpenedAt = useRef(0);
  const form = useForm<BookingFormValues, unknown, BookingFormData>({
    resolver: zodResolver(bookingFormSchema),
    defaultValues: emptyBookingForm({
      skillId: start.skillId,
      areaId: start.areaId,
      requestedWorkerId: start.workerId,
    }),
    mode: 'onTouched',
  });
  const { control, trigger, handleSubmit, setError, subscribe, getFieldState } = form;

  // Once a field shows a message, check it again on every change, so it goes away while typing.
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ name }) => {
          const field = name as BookingField | undefined;
          if (field && getFieldState(field).error) void trigger(field);
        },
      }),
    [subscribe, getFieldState, trigger],
  );

  const goTo = (next: 0 | 1) => {
    if (next === 1) reviewOpenedAt.current = Date.now();
    setStep(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const onValid = (data: BookingFormData) => {
    setFormError(null);
    create.mutate(toCreateBody(data), {
      onSuccess: (booking) =>
        router.replace({ pathname: '/booking/[id]', params: { id: booking.id } }),
      onError: (error) => {
        const apiError = toApiError(error);
        let placed = false;
        for (const [path, message] of Object.entries(apiError.fieldErrors())) {
          const field = formFieldOf(path);
          if (field) {
            setError(field, { type: 'server', message });
            placed = true;
          }
        }
        if (placed) goTo(0);
        else setFormError(apiError.message);
      },
    });
  };

  // Built on press, not during render: the callbacks scroll the ScrollView ref.
  const next = () => void handleSubmit(() => goTo(1))();
  const submit = () => {
    if (Date.now() - reviewOpenedAt.current < SUBMIT_GUARD_MS) return;
    void handleSubmit(onValid, () => goTo(0))();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <BackButton fallback="/home" />
        <Text variant="title">মিস্ত্রী বুক করুন</Text>
      </View>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <StepProgress
          step={step}
          total={2}
          title={step === 0 ? 'কী কাজ, কোথায়, কখন' : 'একবার দেখে নিন'}
        />
        {step === 0 ? (
          <FormFields control={control} />
        ) : (
          <>
            <FormError message={formError} />
            <BookingReview control={control} onEdit={() => goTo(0)} />
          </>
        )}
      </ScrollView>
      <View style={styles.footer}>
        {step === 1 ? (
          <View style={styles.flex}>
            <Button
              title="আগের ধাপ"
              variant="outline"
              fullWidth
              disabled={create.isPending}
              onPress={() => goTo(0)}
            />
          </View>
        ) : null}
        <View style={styles.flex}>
          {step === 1 ? (
            <Button
              key="submit"
              title="বুকিং দিন"
              variant="action"
              fullWidth
              loading={create.isPending}
              onPress={submit}
            />
          ) : (
            <Button key="next" title="পরের ধাপ" fullWidth onPress={next} />
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

function FormFields({ control }: { control: BookingControl }) {
  const skills = useSkills();
  const areas = useAreas();

  if (skills.isPending || areas.isPending) {
    return <ActivityIndicator color={colors.primary} style={styles.loading} />;
  }
  if (skills.isError || areas.isError) {
    return (
      <ErrorState
        message={toApiError(skills.error ?? areas.error).message}
        onRetry={() => {
          void skills.refetch();
          void areas.refetch();
        }}
      />
    );
  }

  return (
    <>
      <RequestedWorker control={control} skills={skills.data} />
      <Card>
        <Text variant="heading">কোথায়?</Text>
        <Controller
          control={control}
          name="areaId"
          render={({ field, fieldState }) => (
            <View style={styles.field}>
              <AreaPicker
                areas={areas.data}
                value={field.value ?? undefined}
                onChange={(area) => {
                  field.onChange(area ?? null);
                  field.onBlur();
                }}
                emptyLabel="এলাকা বাছুন"
                invalid={Boolean(fieldState.error)}
              />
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
          name="address"
          label="ঠিকানা"
          placeholder="বাড়ি, রাস্তা, কোনো চেনা জায়গার পাশে"
          multiline
          textAlignVertical="top"
          numberOfLines={2}
        />
      </Card>
      <Card>
        <Text variant="heading">কী সমস্যা?</Text>
        <FormTextField
          control={control}
          name="description"
          label="কাজের বিবরণ"
          placeholder="যেমন: রান্নাঘরের কল দিয়ে পানি পড়ছে, পাইপও পুরোনো"
          multiline
          textAlignVertical="top"
          numberOfLines={4}
        />
        <Controller
          control={control}
          name="photos"
          render={({ field, fieldState }) => (
            <PhotoListField
              label="সমস্যার ছবি (না দিলেও চলবে)"
              hint="ছবি দেখলে মিস্ত্রী আগে থেকে বুঝতে পারেন।"
              purpose="BOOKING_REQUEST"
              value={field.value}
              onChange={(photos) => {
                field.onChange(photos);
                field.onBlur();
              }}
              max={BOOKING_MAX_PHOTOS}
              error={fieldState.error?.message}
            />
          )}
        />
      </Card>
      <Card>
        <Text variant="heading">কখন?</Text>
        <SchedulePicker control={control} />
      </Card>
    </>
  );
}

/** The worker the customer asked for (if any), then the skill chips. */
function RequestedWorker({ control, skills }: { control: BookingControl; skills: Skill[] }) {
  return (
    <Controller
      control={control}
      name="requestedWorkerId"
      render={({ field }) => (
        <>
          {field.value ? (
            <WorkerNote
              workerId={field.value}
              control={control}
              skills={skills}
              onRemove={() => field.onChange(null)}
            />
          ) : (
            <Card>
              <Text variant="heading">কী কাজ?</Text>
              <SkillChips control={control} skills={skills} />
            </Card>
          )}
        </>
      )}
    />
  );
}

function WorkerNote({
  workerId,
  control,
  skills,
  onRemove,
}: {
  workerId: string;
  control: BookingControl;
  skills: Skill[];
  onRemove: () => void;
}) {
  const worker = useWorkerProfile(workerId);
  return (
    <>
      <Card style={styles.worker}>
        <Text variant="caption" color="textMuted">
          আপনি যে মিস্ত্রীকে চেয়েছেন
        </Text>
        <Text variant="heading">
          {worker.data ? `${worker.data.name} · ${worker.data.workerCode}` : '…'}
        </Text>
        <Text variant="caption" color="textMuted">
          তিনি সেই সময়ে ব্যস্ত থাকলে অ্যাডমিন আপনাকে জানিয়ে অন্য মিস্ত্রী দেবেন।
        </Text>
        <Button title="যেকোনো মিস্ত্রী হলেই চলবে" variant="ghost" onPress={onRemove} />
      </Card>
      <Card>
        <Text variant="heading">কী কাজ?</Text>
        {/* Only what this worker does; every skill if the profile could not be loaded. */}
        <SkillChips control={control} skills={worker.data?.skills ?? skills} />
      </Card>
    </>
  );
}

function SkillChips({ control, skills }: { control: BookingControl; skills: Skill[] }) {
  return (
    <Controller
      control={control}
      name="skillId"
      render={({ field, fieldState }) => (
        <>
          <View style={styles.wrap}>
            {skills.map((skill) => {
              const selected = field.value === skill.id;
              return (
                <Chip
                  key={skill.id}
                  label={skill.nameBn}
                  selected={selected}
                  icon={
                    <SkillIcon
                      name={skill.icon}
                      size={16}
                      color={selected ? colors.primaryForeground : colors.primary}
                    />
                  }
                  onPress={() => {
                    field.onChange(skill.id);
                    field.onBlur();
                  }}
                />
              );
            })}
          </View>
          {fieldState.error ? (
            <Text variant="caption" color="danger">
              {fieldState.error.message}
            </Text>
          ) : null}
        </>
      )}
    />
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  content: { padding: spacing.md, gap: spacing.md },
  loading: { paddingVertical: spacing.xl },
  field: { gap: spacing.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  worker: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  flex: { flex: 1 },
});
