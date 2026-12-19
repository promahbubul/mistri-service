'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  bdPhoneSchema,
  canUpdateWorkerFields,
  formatPhoneLocal,
  nidNumberSchema,
  type AdminCreateWorkerBody,
  type AdminUpdateWorkerBody,
  type AdminWorker,
} from '@/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { SHEET_SECTIONS } from '@/components/layout/detail-sheet';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useMe } from '@/features/auth/hooks';
import { DetailsStep } from '@/features/worker-apply/components/details-step';
import { PhotoField } from '@/features/worker-apply/components/photo-field';
import { WorkStep } from '@/features/worker-apply/components/work-step';
import {
  emptyProfileForm,
  formFieldOfApiPath,
  profileFormFromProfile,
  profileFormSchema,
  toUpdateBody,
  type ProfileForm,
  type ProfileFormData,
  type ProfileFormValues,
} from '@/features/worker-apply/schemas';
import { toApiError } from '@/lib/api-error';
import type { UploadedPhoto } from '@/lib/upload';
import { cn } from '@/lib/utils';

const nameSchema = z
  .string()
  .trim()
  .min(2, 'নাম কমপক্ষে ২ অক্ষরের হতে হবে')
  .max(100, 'নাম ১০০ অক্ষরের বেশি হতে পারবে না');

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

const firstIssue = (schema: z.ZodType, value: unknown) => {
  const result = schema.safeParse(value);
  return result.success ? undefined : (result.error.issues[0]?.message ?? 'সঠিক তথ্য দিন');
};

type Save<Body> = (
  body: Body,
  callbacks: { onSuccess: () => void; onError: (error: unknown) => void },
) => void;

type Props = { pending: boolean; onCancel: () => void } & (
  | { worker: AdminWorker; onSave: Save<AdminUpdateWorkerBody>; onDone: () => void }
  | { worker?: undefined; onSave: Save<AdminCreateWorkerBody>; onDone: () => void }
);

/**
 * One worker for the staff: who they are, the papers and the work. Adding needs the NID and both
 * photos; editing sends only what was changed, and only an ADMIN sees the phone and NID fields.
 */
export function WorkerForm(props: Props) {
  const { worker, pending, onCancel } = props;
  const role = useMe().data?.role;
  const sensitive = !worker || (role !== undefined && canUpdateWorkerFields(role, { phone: '' }));
  const [identity, setIdentity] = useState<Identity>({
    name: worker?.name ?? '',
    phone: worker ? formatPhoneLocal(worker.phone) : '',
    avatar: null,
    nidNumber: '',
    nidFront: null,
    nidBack: null,
    certificate: null,
  });
  const [errors, setErrors] = useState<IdentityErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const form: ProfileForm = useForm<ProfileFormValues, unknown, ProfileFormData>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: worker ? profileFormFromProfile(worker) : emptyProfileForm,
    mode: 'onTouched',
  });

  const set = <K extends keyof Identity>(field: K, value: Identity[K]) => {
    setIdentity((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const check = (): IdentityErrors => {
    const found: IdentityErrors = {
      name: firstIssue(nameSchema, identity.name),
      phone: firstIssue(bdPhoneSchema, identity.phone),
    };
    if (!worker || identity.nidNumber.trim() !== '') {
      found.nidNumber = firstIssue(nidNumberSchema, identity.nidNumber);
    }
    if (!worker && !identity.nidFront) found.nidFront = 'NID-এর সামনের ছবি দিন';
    if (!worker && !identity.nidBack) found.nidBack = 'NID-এর পেছনের ছবি দিন';
    if (form.getValues('engineer') && !worker?.engineer && !identity.certificate) {
      found.certificate = 'ডিগ্রির সার্টিফিকেটের ছবি দিন';
    }
    return found;
  };

  const onError = (error: unknown) => {
    const apiError = toApiError(error);
    const placed: IdentityErrors = {};
    let shown = false;
    for (const [path, message] of Object.entries(apiError.fieldErrors())) {
      const own = IDENTITY_OF_PATH[path];
      const field = formFieldOfApiPath(path);
      if (own) {
        placed[own] = message;
        shown = true;
      } else if (field && PROFILE_FIELDS.has(field)) {
        form.setError(field as keyof ProfileFormValues, { type: 'server', message });
        shown = true;
      }
    }
    setErrors(placed);
    // The wrong field can be far up the page, so the reason is said next to the button too.
    setFormError(shown ? `${apiError.message}। লাল লেখা ঘরগুলো দেখুন।` : apiError.message);
  };

  const send = (data: ProfileFormData) => {
    const { engineer, ...profile } = toUpdateBody(data);
    const certificateKey = identity.certificate?.key;
    const callbacks = { onSuccess: props.onDone, onError };
    const name = identity.name.trim();
    const avatarKey = identity.avatar?.key;
    if (props.worker) {
      const phone = bdPhoneSchema.parse(identity.phone);
      props.onSave(
        {
          ...profile,
          engineer: engineer && { ...engineer, certificateKey },
          name,
          avatarKey,
          ...(sensitive
            ? {
                phone: phone === props.worker.phone ? undefined : phone,
                nidNumber: identity.nidNumber.trim() || undefined,
                nidFrontKey: identity.nidFront?.key,
                nidBackKey: identity.nidBack?.key,
              }
            : {}),
        },
        callbacks,
      );
      return;
    }
    props.onSave(
      {
        ...profile,
        skillIds: data.skillIds,
        areaIds: data.areaIds,
        experienceYears: data.experienceYears,
        engineer: data.engineer
          ? { ...data.engineer, certificateKey: certificateKey ?? '' }
          : undefined,
        name,
        phone: identity.phone,
        avatarKey,
        nidNumber: identity.nidNumber,
        nidFrontKey: identity.nidFront?.key ?? '',
        nidBackKey: identity.nidBack?.key ?? '',
      },
      callbacks,
    );
  };

  const submit = () => {
    const found = check();
    setErrors(found);
    const incomplete = () => setFormError('কিছু ঘর ঠিক নেই, লাল লেখাগুলো দেখুন।');
    void form.handleSubmit((data) => {
      if (Object.values(found).some(Boolean)) return incomplete();
      setFormError(null);
      send(data);
    }, incomplete)();
  };

  const input = (
    field: 'name' | 'phone' | 'nidNumber',
    label: string,
    options: { hint?: string; placeholder?: string; maxLength: number; numeric?: boolean },
  ) => (
    <FormField id={`worker-${field}`} label={label} hint={options.hint} error={errors[field]}>
      <Input
        id={`worker-${field}`}
        autoComplete="off"
        inputMode={options.numeric ? 'numeric' : undefined}
        placeholder={options.placeholder}
        maxLength={options.maxLength}
        className="h-11"
        value={identity[field]}
        aria-invalid={Boolean(errors[field])}
        aria-describedby={describedBy(`worker-${field}`, errors[field], options.hint)}
        onChange={(event) => set(field, event.target.value)}
      />
    </FormField>
  );

  return (
    <form
      noValidate
      className={cn('min-w-0', SHEET_SECTIONS)}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Card>
        <CardContent className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">পরিচয়</h2>
          <div className="flex flex-col gap-5 sm:flex-row">
            <PhotoField
              label="মিস্ত্রীর ছবি"
              purpose="AVATAR"
              shape="square"
              currentUrl={worker?.avatarUrl}
              value={identity.avatar}
              onChange={(photo) => set('avatar', photo)}
              error={errors.avatar}
            />
            <div className="grid min-w-0 flex-1 content-start gap-4 sm:grid-cols-2">
              {input('name', 'নাম', { maxLength: 100 })}
              {sensitive
                ? input('phone', 'মোবাইল নম্বর', {
                    maxLength: 20,
                    numeric: true,
                    placeholder: '01XXXXXXXXX',
                    hint: worker ? 'বদলালে নতুন নম্বর দিয়ে আবার লগইন করতে হবে' : undefined,
                  })
                : null}
            </div>
          </div>
        </CardContent>
      </Card>
      {sensitive ? (
        <Card>
          <CardContent className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold">জাতীয় পরিচয়পত্র (NID)</h2>
            {worker ? (
              <p className="text-sm text-muted-foreground">
                যেটা বদলাতে চান শুধু সেটা দিন, বাকিটা আগের মতোই থাকবে।
              </p>
            ) : null}
            <div className="sm:max-w-sm">
              {input('nidNumber', worker ? 'নতুন NID নম্বর' : 'NID নম্বর', {
                maxLength: 21,
                numeric: true,
                placeholder: '১০, ১৩ বা ১৭ সংখ্যা',
              })}
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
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
            </div>
          </CardContent>
        </Card>
      ) : null}
      <WorkStep form={form} />
      <DetailsStep
        form={form}
        certificate={
          <PhotoField
            label="ডিগ্রির সার্টিফিকেটের ছবি"
            hint={worker?.engineer ? 'না দিলে আগের সার্টিফিকেটই থাকবে' : undefined}
            purpose="CERTIFICATE"
            value={identity.certificate}
            onChange={(photo) => set('certificate', photo)}
            error={errors.certificate}
          />
        }
      />
      <Card>
        <CardContent className="flex flex-col gap-3">
          <FormError message={formError} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="lg" className="h-11" onClick={onCancel}>
              বাতিল
            </Button>
            <Button type="submit" size="lg" className="h-11" disabled={pending}>
              {pending ? 'সংরক্ষণ হচ্ছে…' : worker ? 'সংরক্ষণ করুন' : 'মিস্ত্রী যোগ করুন'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
