import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm, type FieldErrors } from 'react-hook-form';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormError } from '@/components/form/form-error';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { colors, spacing } from '@/theme';

import { useApplyAsWorker } from '../hooks';
import {
  APPLY_STEPS,
  applyFormSchema,
  asProfileControl,
  emptyEngineerForm,
  formFieldOfApiPath,
  stepOfField,
  toApplyBody,
  type ApplyControl,
  type ApplyField,
  type ApplyFormData,
  type ApplyFormValues,
} from '../schemas';

import { DetailsStep } from './details-step';
import { IdentityStep } from './identity-step';
import { PhotoField } from './photo-field';
import { ReviewStep } from './review-step';
import { StepProgress } from './step-progress';
import { WorkStep } from './work-step';

const LAST_STEP = APPLY_STEPS.length - 1;
/** A double tap on "পরের ধাপ" must not land on "আবেদন জমা দিন" and skip the review. */
const SUBMIT_GUARD_MS = 700;

/** Messages for the errors a worker can do something about. */
const APPLY_MESSAGES: Record<string, { field?: ApplyField; message: string }> = {
  NID_ALREADY_REGISTERED: {
    field: 'nidNumber',
    message: 'এই NID দিয়ে আগেই একজন মিস্ত্রী নিবন্ধিত আছেন। ভুল মনে হলে সাপোর্টে ফোন করুন।',
  },
  WORKER_ALREADY_APPLIED: { message: 'আপনার আবেদন আগেই জমা হয়েছে। ড্যাশবোর্ডে অবস্থা দেখুন।' },
};

/**
 * "মিস্ত্রী হিসেবে যোগ দিন": four steps, each checked before the next. `reapply` when a
 * rejected worker fixes the application.
 */
export function WorkerApplyView({
  initial,
  reapply = false,
}: {
  initial: ApplyFormValues;
  reapply?: boolean;
}) {
  const apply = useApplyAsWorker();
  const [step, setStep] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const reviewOpenedAt = useRef(0);
  const {
    control,
    trigger,
    handleSubmit,
    setError,
    subscribe,
    getFieldState,
    getValues,
    setValue,
  } = useForm<ApplyFormValues, unknown, ApplyFormData>({
    resolver: zodResolver(applyFormSchema),
    defaultValues: initial,
    mode: 'onTouched',
  });

  // Once a field shows a message, check it again on every change, so the message goes away while
  // typing instead of on blur (which moves the buttons under the next tap).
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ name }) => {
          const field = name as ApplyField | undefined;
          if (field && getFieldState(field).error) void trigger(field);
        },
      }),
    [subscribe, getFieldState, trigger],
  );

  /** The engineer details are in the form only while an ENGINEER skill is chosen. */
  const syncEngineer = (chosen: boolean) => {
    const current = getValues('engineer');
    if (chosen && !current) setValue('engineer', emptyEngineerForm);
    if (!chosen && current) setValue('engineer', null);
  };

  const goTo = (next: number) => {
    if (next === LAST_STEP) reviewOpenedAt.current = Date.now();
    setStep(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const next = async () => {
    if (await trigger(APPLY_STEPS[step]?.fields ?? [], { shouldFocus: true })) goTo(step + 1);
  };

  /** Back to the first step that has a problem. */
  const showFirstProblem = (fields: ApplyField[]) => {
    const steps = fields.map(stepOfField).filter((i) => i >= 0);
    if (steps.length > 0) goTo(Math.min(...steps));
  };

  const onInvalid = (errors: FieldErrors<ApplyFormValues>) =>
    showFirstProblem(Object.keys(errors) as ApplyField[]);

  const onValid = (data: ApplyFormData) => {
    setFormError(null);
    apply.mutate(toApplyBody(data), {
      onSuccess: () => router.replace('/dashboard'),
      onError: (error) => {
        const apiError = toApiError(error);
        const known = APPLY_MESSAGES[apiError.code];
        if (known?.field) {
          setError(known.field, { type: 'server', message: known.message });
          showFirstProblem([known.field]);
          return;
        }
        const placed: ApplyField[] = [];
        for (const [path, message] of Object.entries(apiError.fieldErrors())) {
          const field = formFieldOfApiPath(path);
          if (field) {
            setError(field, { type: 'server', message });
            placed.push(field);
          }
        }
        if (placed.length > 0) showFirstProblem(placed);
        else setFormError(known?.message ?? apiError.message);
      },
    });
  };

  // Built on press, not during render: the callbacks scroll the ScrollView ref.
  const submit = () => {
    if (Date.now() - reviewOpenedAt.current < SUBMIT_GUARD_MS) return;
    void handleSubmit(onValid, onInvalid)();
  };

  const current = APPLY_STEPS[step] ?? APPLY_STEPS[0]!;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <BackButton fallback="/" />
        <Text variant="title">{reapply ? 'আবার আবেদন করুন' : 'মিস্ত্রী হিসেবে যোগ দিন'}</Text>
      </View>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <StepProgress step={step} total={APPLY_STEPS.length} title={current.title} />
        {step === LAST_STEP ? <FormError message={formError} /> : null}
        {step === 0 ? (
          <WorkStep control={asProfileControl(control)} onEngineerChosen={syncEngineer} />
        ) : null}
        {step === 1 ? (
          <DetailsStep
            control={asProfileControl(control)}
            certificate={<CertificateField control={control} />}
          />
        ) : null}
        {step === 2 ? <IdentityStep control={control} /> : null}
        {step === LAST_STEP ? <ReviewStep control={control} onEdit={goTo} /> : null}
      </ScrollView>
      <View style={styles.footer}>
        {step > 0 ? (
          <View style={styles.flex}>
            <Button
              title="আগের ধাপ"
              variant="outline"
              fullWidth
              disabled={apply.isPending}
              onPress={() => goTo(step - 1)}
            />
          </View>
        ) : null}
        <View style={styles.flex}>
          {step === LAST_STEP ? (
            <Button
              key="submit"
              title="আবেদন জমা দিন"
              variant="action"
              fullWidth
              loading={apply.isPending}
              onPress={submit}
            />
          ) : (
            <Button key="next" title="পরের ধাপ" fullWidth onPress={() => void next()} />
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

/** The degree certificate: private like the NID, only the admin looks at it. */
function CertificateField({ control }: { control: ApplyControl }) {
  return (
    <Controller
      control={control}
      name="engineer.certificate"
      render={({ field, fieldState }) => (
        <PhotoField
          label="ডিগ্রির সার্টিফিকেটের ছবি"
          hint="গোপন রাখা হয়, শুধু অ্যাডমিন যাচাইয়ের জন্য দেখবেন"
          purpose="CERTIFICATE"
          value={field.value}
          onChange={(photo) => {
            field.onChange(photo);
            field.onBlur();
          }}
          error={fieldState.error?.message}
        />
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
