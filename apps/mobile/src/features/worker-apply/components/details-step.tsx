import type { ReactNode } from 'react';

import { FormTextField } from '@/components/form/text-field';
import { Card } from '@/components/ui/card';

import type { ProfileControl } from '../schemas';

import { EngineerFields } from './engineer-fields';

/**
 * Step 2: experience and price. Only experience is required; engineers add their degree, and in
 * the application the certificate (`certificate`).
 */
export function DetailsStep({
  control,
  certificate,
}: {
  control: ProfileControl;
  certificate?: ReactNode;
}) {
  return (
    <>
      <Card>
        <FormTextField
          control={control}
          name="experienceYears"
          label="কত বছর ধরে কাজ করছেন?"
          placeholder="যেমন ৫"
          keyboardType="number-pad"
          maxLength={2}
        />
        <FormTextField
          control={control}
          name="dailyRate"
          label="দৈনিক মজুরি (টাকা)"
          placeholder="যেমন ৮০০"
          hint="খালি রাখলে গ্রাহক দেখবেন 'আলোচনা সাপেক্ষে'"
          keyboardType="number-pad"
          maxLength={5}
        />
        <FormTextField
          control={control}
          name="contractNote"
          label="চুক্তিতে কাজের দাম (ইচ্ছা হলে)"
          placeholder="যেমন: পুরো বাসার ওয়্যারিং ১৫,০০০ টাকা থেকে"
          multiline
        />
      </Card>
      <Card>
        <FormTextField
          control={control}
          name="training"
          label="প্রশিক্ষণ (ইচ্ছা হলে)"
          placeholder="যেমন: যুব উন্নয়নের ইলেকট্রিক কোর্স"
          multiline
        />
        <FormTextField
          control={control}
          name="bio"
          label="নিজের সম্পর্কে দু-এক লাইন (ইচ্ছা হলে)"
          placeholder="কী ধরনের কাজ ভালো পারেন, গ্রাহককে কী বলতে চান"
          multiline
        />
      </Card>
      <EngineerFields control={control} certificate={certificate} />
    </>
  );
}
