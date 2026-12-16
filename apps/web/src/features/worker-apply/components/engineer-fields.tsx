'use client';

import {
  ENGINEER_DEGREE_MAX_LENGTH,
  ENGINEER_INSTITUTION_MAX_LENGTH,
  ENGINEER_MEMBERSHIP_MAX_LENGTH,
} from '@/contracts';
import { GraduationCap } from 'lucide-react';
import type { ReactNode } from 'react';
import { useWatch } from 'react-hook-form';

import { describedBy, FormField } from '@/components/form/form-field';
import { FormError } from '@/components/form/form-error';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

import { recheckOnChange, type ProfileForm } from '../schemas';

const FEE_HINT = "খালি রাখলে গ্রাহক দেখবেন 'আলোচনা সাপেক্ষে'";

type EngineerField = 'degree' | 'institution' | 'passingYear' | 'membershipNo' | 'consultationFee';

/**
 * The engineer's degree and fee, shown while an ENGINEER skill is chosen (decision 0008).
 * `certificate` is the photo field, which only the application has.
 */
export function EngineerFields({
  form,
  certificate,
}: {
  form: ProfileForm;
  certificate?: ReactNode;
}) {
  const engineer = useWatch({ control: form.control, name: 'engineer' });
  const errors = form.formState.errors.engineer;
  if (!engineer) return null;

  const input = (
    name: EngineerField,
    label: string,
    props: { placeholder: string; maxLength: number; inputMode?: 'numeric'; hint?: string },
  ) => {
    const id = `engineer-${name}`;
    const error = errors?.[name]?.message;
    return (
      <FormField id={id} label={label} error={error} hint={props.hint}>
        <Input
          id={id}
          inputMode={props.inputMode}
          placeholder={props.placeholder}
          maxLength={props.maxLength}
          className="h-11"
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy(id, error, props.hint)}
          {...form.register(`engineer.${name}`, recheckOnChange(form, `engineer.${name}`))}
        />
      </FormField>
    );
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <h3 className="flex items-center gap-2 font-semibold">
          <GraduationCap className="size-5 text-primary" aria-hidden />
          ইঞ্জিনিয়ারিং যোগ্যতা
        </h3>
        <FormError message={errors?.message} />
        <div className="grid gap-4 sm:grid-cols-2">
          {input('degree', 'ডিগ্রি', {
            placeholder: 'যেমন বিএসসি ইন সিভিল ইঞ্জিনিয়ারিং',
            maxLength: ENGINEER_DEGREE_MAX_LENGTH,
          })}
          {input('institution', 'প্রতিষ্ঠান', {
            placeholder: 'যেমন বুয়েট',
            maxLength: ENGINEER_INSTITUTION_MAX_LENGTH,
          })}
          {input('passingYear', 'পাসের বছর', {
            placeholder: 'যেমন ২০১৮',
            maxLength: 4,
            inputMode: 'numeric',
          })}
          {input('membershipNo', 'IEB বা অন্য সদস্য নম্বর (ইচ্ছা হলে)', {
            placeholder: 'যেমন M-12345',
            maxLength: ENGINEER_MEMBERSHIP_MAX_LENGTH,
          })}
          {input('consultationFee', 'পরামর্শ ফি (টাকা)', {
            placeholder: 'যেমন ১০০০',
            maxLength: 6,
            inputMode: 'numeric',
            hint: FEE_HINT,
          })}
        </div>
        {certificate}
      </CardContent>
    </Card>
  );
}
