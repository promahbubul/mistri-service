import { zodResolver } from '@hookform/resolvers/zod';
import {
  adminUpdateWorkerBodySchema,
  canUpdateWorkerFields,
  formatPhoneLocal,
  type AdminWorker,
} from '@/contracts';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import { DetailScreen } from '@/components/detail-screen';
import { FormError } from '@/components/form/form-error';
import { TextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { DetailsStep } from '@/features/worker-apply/components/details-step';
import { PhotoField } from '@/features/worker-apply/components/photo-field';
import { WorkStep } from '@/features/worker-apply/components/work-step';
import {
  emptyEngineerForm,
  formFieldOfApiPath,
  profileFormFromProfile,
  profileFormSchema,
  toUpdateBody,
  type ProfileFormData,
  type ProfileFormValues,
} from '@/features/worker-apply/schemas';
import { toApiError } from '@/lib/api-error';
import { toAsciiDigits } from '@/lib/search';
import { useSession } from '@/lib/session';
import type { UploadedPhoto } from '@/lib/upload';

import { useAdminWorker, useUpdateWorker } from '../hooks';

/** What the worker's own profile form does not have. */
interface Identity {
  name: string;
  phone: string;
  avatar: UploadedPhoto | null;
  nidNumber: string;
  nidFront: UploadedPhoto | null;
  nidBack: UploadedPhoto | null;
  certificate: UploadedPhoto | null;
}
type IdentityErrors = Partial<Record<keyof Identity, string>>;

/** Api field → the field of this form that shows its message. */
const IDENTITY_OF_PATH: Record<string, keyof Identity | undefined> = {
  name: 'name',
  phone: 'phone',
  avatarKey: 'avatar',
  nidNumber: 'nidNumber',
  nidFrontKey: 'nidFront',
  nidBackKey: 'nidBack',
  'engineer.certificateKey': 'certificate',
};
const PROFILE_FIELDS = new Set<string>(Object.keys(profileFormSchema.shape));
const INCOMPLETE = 'কিছু ঘর ঠিক নেই, লাল লেখাগুলো দেখুন।';

/** The staff correct one worker: who they are, the papers (ADMIN only) and the work. */
export function AdminWorkerEditView({ id }: { id: string }) {
  const worker = useAdminWorker(id);
  return (
    <DetailScreen
      back={{ pathname: '/admin-worker/[id]', params: { id } }}
      title="মিস্ত্রীর তথ্য বদলান"
      query={worker}
      missing="এই মিস্ত্রীকে পাওয়া যায়নি।"
      refreshable={false}
    >
      {(data) => <EditForm worker={data} />}
    </DetailScreen>
  );
}

function EditForm({ worker }: { worker: AdminWorker }) {
  const { role } = useSession();
  // The phone is the login and the NID is the identity: only an ADMIN changes them.
  const sensitive = role !== null && canUpdateWorkerFields(role, { phone: '' });
  const update = useUpdateWorker();
  const [identity, setIdentity] = useState<Identity>({
    name: worker.name,
    phone: formatPhoneLocal(worker.phone),
    avatar: null,
    nidNumber: '',
    nidFront: null,
    nidBack: null,
    certificate: null,
  });
  const [errors, setErrors] = useState<IdentityErrors>({});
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

  const set = <K extends keyof Identity>(field: K, value: Identity[K]) => {
    setIdentity((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const syncEngineer = (chosen: boolean) => {
    const current = getValues('engineer');
    if (chosen && !current) {
      setValue('engineer', profileFormFromProfile(worker).engineer ?? emptyEngineerForm);
    }
    if (!chosen && current) setValue('engineer', null);
  };

  /** Puts each message at its field; false when none of them has one here. */
  const placeErrors = (fields: Record<string, string>) => {
    const placed: IdentityErrors = {};
    let shown = false;
    for (const [path, message] of Object.entries(fields)) {
      const own = IDENTITY_OF_PATH[path];
      const field = formFieldOfApiPath(path);
      if (own) {
        placed[own] = message;
        shown = true;
      } else if (field && PROFILE_FIELDS.has(field)) {
        setError(field as keyof ProfileFormValues, { type: 'server', message });
        shown = true;
      }
    }
    setErrors(placed);
    return shown;
  };

  const send = (data: ProfileFormData) => {
    const certificateKey = identity.certificate?.key;
    if (data.engineer && !worker.engineer && !certificateKey) {
      setErrors({ certificate: 'ডিগ্রির সার্টিফিকেটের ছবি দিন' });
      setFormError(INCOMPLETE);
      return;
    }
    const { engineer, ...profile } = toUpdateBody(data);
    const phone = toAsciiDigits(identity.phone);
    const body = {
      ...profile,
      engineer: engineer && { ...engineer, certificateKey },
      name: identity.name,
      avatarKey: identity.avatar?.key,
      ...(sensitive
        ? {
            phone: phone === formatPhoneLocal(worker.phone) ? undefined : phone,
            nidNumber: toAsciiDigits(identity.nidNumber) || undefined,
            nidFrontKey: identity.nidFront?.key,
            nidBackKey: identity.nidBack?.key,
          }
        : {}),
    };
    const parsed = adminUpdateWorkerBodySchema.safeParse(body);
    if (!parsed.success) {
      const { issues } = parsed.error;
      const fields = Object.fromEntries(
        issues.map((issue) => [issue.path.join('.'), issue.message]),
      );
      setFormError(placeErrors(fields) ? INCOMPLETE : (issues[0]?.message ?? INCOMPLETE));
      return;
    }
    setFormError(null);
    setErrors({});
    update.mutate(
      { id: worker.id, body },
      {
        onSuccess: () => {
          if (router.canGoBack()) router.back();
          else router.replace({ pathname: '/admin-worker/[id]', params: { id: worker.id } });
        },
        onError: (error) => {
          const apiError = toApiError(error);
          // The wrong field can be far up the screen, so the reason is said at the button too.
          setFormError(
            placeErrors(apiError.fieldErrors())
              ? `${apiError.message}। লাল লেখা ঘরগুলো দেখুন।`
              : apiError.message,
          );
        },
      },
    );
  };

  return (
    <>
      <Card>
        <Text variant="heading">পরিচয়</Text>
        <PhotoField
          label="মিস্ত্রীর ছবি"
          purpose="AVATAR"
          shape="square"
          currentUrl={worker.avatarUrl}
          value={identity.avatar}
          onChange={(photo) => set('avatar', photo)}
          error={errors.avatar}
        />
        <TextField
          label="নাম"
          maxLength={100}
          value={identity.name}
          onChangeText={(value) => set('name', value)}
          error={errors.name}
        />
        {sensitive ? (
          <TextField
            label="মোবাইল নম্বর"
            hint="বদলালে নতুন নম্বর দিয়ে আবার লগইন করতে হবে"
            keyboardType="phone-pad"
            maxLength={20}
            value={identity.phone}
            onChangeText={(value) => set('phone', value)}
            error={errors.phone}
          />
        ) : null}
      </Card>
      {sensitive ? (
        <Card>
          <Text variant="heading">জাতীয় পরিচয়পত্র (NID)</Text>
          <Text variant="caption" color="textMuted">
            যেটা বদলাতে চান শুধু সেটা দিন, বাকিটা আগের মতোই থাকবে।
          </Text>
          <TextField
            label="নতুন NID নম্বর"
            placeholder="১০, ১৩ বা ১৭ সংখ্যা"
            keyboardType="number-pad"
            maxLength={21}
            value={identity.nidNumber}
            onChangeText={(value) => set('nidNumber', value)}
            error={errors.nidNumber}
          />
          <PhotoField
            label="NID-এর সামনের ছবি"
            purpose="NID"
            value={identity.nidFront}
            onChange={(photo) => set('nidFront', photo)}
            error={errors.nidFront}
          />
          <PhotoField
            label="NID-এর পেছনের ছবি"
            purpose="NID"
            value={identity.nidBack}
            onChange={(photo) => set('nidBack', photo)}
            error={errors.nidBack}
          />
        </Card>
      ) : null}
      <WorkStep control={control} onEngineerChosen={syncEngineer} />
      <DetailsStep
        control={control}
        certificate={
          <PhotoField
            label="ডিগ্রির সার্টিফিকেটের ছবি"
            hint={worker.engineer ? 'না দিলে আগের সার্টিফিকেটই থাকবে' : undefined}
            purpose="CERTIFICATE"
            value={identity.certificate}
            onChange={(photo) => set('certificate', photo)}
            error={errors.certificate}
          />
        }
      />
      <FormError message={formError} />
      <Button
        title="সংরক্ষণ করুন"
        fullWidth
        loading={update.isPending}
        onPress={() => void handleSubmit(send, () => setFormError(INCOMPLETE))()}
      />
    </>
  );
}
