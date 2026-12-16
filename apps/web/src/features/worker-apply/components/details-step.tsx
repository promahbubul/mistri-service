'use client';

import type { ReactNode } from 'react';

import { describedBy, FormField } from '@/components/form/form-field';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

import { recheckOnChange, type ProfileForm } from '../schemas';

import { EngineerFields } from './engineer-fields';

const RATE_HINT = "খালি রাখলে গ্রাহক দেখবেন 'আলোচনা সাপেক্ষে'";

/**
 * Step 2: experience and price. Only experience is required; engineers add their degree, and in
 * the application the certificate (`certificate`).
 */
export function DetailsStep({ form, certificate }: { form: ProfileForm; certificate?: ReactNode }) {
  const {
    register,
    formState: { errors },
  } = form;
  return (
    <>
      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="experienceYears"
            label="কত বছর ধরে কাজ করছেন?"
            error={errors.experienceYears?.message}
          >
            <Input
              id="experienceYears"
              inputMode="numeric"
              placeholder="যেমন ৫"
              maxLength={2}
              className="h-11"
              aria-invalid={Boolean(errors.experienceYears)}
              aria-describedby={describedBy('experienceYears', errors.experienceYears?.message)}
              {...register('experienceYears', recheckOnChange(form, 'experienceYears'))}
            />
          </FormField>
          <FormField
            id="dailyRate"
            label="দৈনিক মজুরি (টাকা)"
            error={errors.dailyRate?.message}
            hint={RATE_HINT}
          >
            <Input
              id="dailyRate"
              inputMode="numeric"
              placeholder="যেমন ৮০০"
              maxLength={5}
              className="h-11"
              aria-invalid={Boolean(errors.dailyRate)}
              aria-describedby={describedBy('dailyRate', errors.dailyRate?.message, RATE_HINT)}
              {...register('dailyRate', recheckOnChange(form, 'dailyRate'))}
            />
          </FormField>
          <div className="sm:col-span-2">
            <FormField
              id="contractNote"
              label="চুক্তিতে কাজের দাম (ইচ্ছা হলে)"
              error={errors.contractNote?.message}
            >
              <Textarea
                id="contractNote"
                placeholder="যেমন: পুরো বাসার ওয়্যারিং ১৫,০০০ টাকা থেকে"
                aria-invalid={Boolean(errors.contractNote)}
                aria-describedby={describedBy('contractNote', errors.contractNote?.message)}
                {...register('contractNote', recheckOnChange(form, 'contractNote'))}
              />
            </FormField>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="flex flex-col gap-4">
          <FormField id="training" label="প্রশিক্ষণ (ইচ্ছা হলে)" error={errors.training?.message}>
            <Textarea
              id="training"
              placeholder="যেমন: যুব উন্নয়নের ইলেকট্রিক কোর্স"
              aria-invalid={Boolean(errors.training)}
              aria-describedby={describedBy('training', errors.training?.message)}
              {...register('training', recheckOnChange(form, 'training'))}
            />
          </FormField>
          <FormField id="bio" label="নিজের সম্পর্কে দু-এক লাইন (ইচ্ছা হলে)" error={errors.bio?.message}>
            <Textarea
              id="bio"
              placeholder="কী ধরনের কাজ ভালো পারেন, গ্রাহককে কী বলতে চান"
              aria-invalid={Boolean(errors.bio)}
              aria-describedby={describedBy('bio', errors.bio?.message)}
              {...register('bio', recheckOnChange(form, 'bio'))}
            />
          </FormField>
        </CardContent>
      </Card>
      <EngineerFields form={form} certificate={certificate} />
    </>
  );
}
