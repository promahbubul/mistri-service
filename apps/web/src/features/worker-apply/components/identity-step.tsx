'use client';

import { ShieldCheck } from 'lucide-react';
import { Controller } from 'react-hook-form';

import { describedBy, FormField } from '@/components/form/form-field';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

import { recheckOnChange, type ApplyForm } from '../schemas';

import { PhotoField } from './photo-field';

/** Step 3: NID number and photos (private, only the admin sees them), and a face photo. */
export function IdentityStep({ form }: { form: ApplyForm }) {
  const {
    register,
    control,
    formState: { errors },
  } = form;
  return (
    <>
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        NID নম্বর আর ছবি গোপন রাখা হয়। শুধু অ্যাডমিন যাচাইয়ের জন্য দেখবেন, গ্রাহক কখনো দেখবেন না।
      </p>
      <Card>
        <CardContent className="flex flex-col gap-5">
          <FormField id="nidNumber" label="NID নম্বর" error={errors.nidNumber?.message}>
            <Input
              id="nidNumber"
              inputMode="numeric"
              autoComplete="off"
              placeholder="১০, ১৩ বা ১৭ সংখ্যা"
              maxLength={21}
              className="h-11 max-w-sm"
              aria-invalid={Boolean(errors.nidNumber)}
              aria-describedby={describedBy('nidNumber', errors.nidNumber?.message)}
              {...register('nidNumber', recheckOnChange(form, 'nidNumber'))}
            />
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <Controller
              control={control}
              name="nidFront"
              render={({ field, fieldState }) => (
                <PhotoField
                  label="NID-এর সামনের ছবি"
                  purpose="NID"
                  value={field.value}
                  onChange={(photo) => {
                    field.onChange(photo);
                    field.onBlur();
                  }}
                  error={fieldState.error?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="nidBack"
              render={({ field, fieldState }) => (
                <PhotoField
                  label="NID-এর পেছনের ছবি"
                  hint="লেখা যেন পরিষ্কার পড়া যায়"
                  purpose="NID"
                  value={field.value}
                  onChange={(photo) => {
                    field.onChange(photo);
                    field.onBlur();
                  }}
                  error={fieldState.error?.message}
                />
              )}
            />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <Controller
            control={control}
            name="avatar"
            render={({ field, fieldState }) => (
              <PhotoField
                label="আপনার ছবি (ইচ্ছা হলে)"
                hint="মুখ পরিষ্কার দেখা গেলে গ্রাহক বেশি ভরসা পান"
                purpose="AVATAR"
                shape="square"
                value={field.value}
                onChange={(photo) => {
                  field.onChange(photo);
                  field.onBlur();
                }}
                error={fieldState.error?.message}
              />
            )}
          />
        </CardContent>
      </Card>
    </>
  );
}
