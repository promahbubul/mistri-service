'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { AdminSkill } from '@mistri/shared';
import { useId, useState, type ComponentProps } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { FormError } from '@/components/form/form-error';
import { describedBy, FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { applyApiError } from '@/features/auth/errors';
import { SKILL_ICONS, SkillIcon } from '@/features/worker-search/components/skill-icon';
import { cn } from '@/lib/utils';

import { useCreateSkill, useUpdateSkill } from '../hooks';
import {
  changedSkill,
  newSkill,
  skillFormSchema,
  slugFrom,
  toSkillForm,
  type SkillFormData,
  type SkillFormValues,
} from '../schemas';

const FIELDS = ['nameBn', 'nameEn', 'slug', 'icon', 'commissionRateBps', 'sortOrder'] as const;

/** A new work category, or everything but the slug of one that exists. */
export function SkillForm({
  skill,
  skills,
  onClose,
}: {
  skill?: AdminSkill;
  skills: readonly AdminSkill[];
  onClose: () => void;
}) {
  const prefix = useId();
  // As it was when the form opened: the list may be read again meanwhile.
  const [saved] = useState(skill);
  const [formError, setFormError] = useState<string | null>(null);
  const create = useCreateSkill();
  const update = useUpdateSkill();
  const pending = create.isPending || update.isPending;
  const form = useForm<SkillFormValues, unknown, SkillFormData>({
    resolver: zodResolver(skillFormSchema),
    defaultValues: saved ? toSkillForm(saved) : newSkill(skills),
    mode: 'onTouched',
  });
  const { errors, dirtyFields } = form.formState;

  const options = {
    onSuccess: ({ nameBn }: AdminSkill) => {
      toast.success(`${nameBn} ${saved ? 'সংরক্ষণ' : 'যোগ'} হয়েছে`);
      onClose();
    },
    onError: (error: unknown) => setFormError(applyApiError(error, FIELDS, form.setError)),
  };
  const submit = form.handleSubmit((data) => {
    setFormError(null);
    if (!saved) {
      create.mutate(data, options);
      return;
    }
    const body = changedSkill(saved, data);
    if (body) update.mutate({ id: saved.id, body }, options);
    else setFormError('কিছু বদলানো হয়নি।');
  });

  const textField = (
    name: Exclude<(typeof FIELDS)[number], 'icon'>,
    label: string,
    { hint, ...input }: { hint?: string } & ComponentProps<'input'> = {},
  ) => {
    const id = `${prefix}-${name}`;
    const error = errors[name]?.message;
    return (
      <FormField id={id} label={label} error={error} hint={hint}>
        <Input
          id={id}
          autoComplete="off"
          className="h-11"
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy(id, error, hint)}
          {...input}
          {...form.register(name, {
            onChange: (event: { target: { value: string } }) => {
              // Follows the English name until the admin writes their own.
              if (name === 'nameEn' && !saved && !dirtyFields.slug) {
                form.setValue('slug', slugFrom(event.target.value), {
                  shouldValidate: form.formState.isSubmitted,
                });
              }
            },
          })}
        />
      </FormField>
    );
  };

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
      <h2 className="text-lg font-semibold">{saved ? 'বিভাগ বদলান' : 'নতুন বিভাগ'}</h2>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {textField('nameBn', 'বাংলা নাম', { placeholder: 'যেমন: প্লাম্বার' })}
        {textField('nameEn', 'ইংরেজি নাম', { placeholder: 'যেমন: Plumber' })}
      </div>
      {saved ? (
        <p className="text-sm text-muted-foreground">
          লিংকের নাম <span className="font-medium text-foreground">{saved.slug}</span>, এটা আর
          বদলানো যায় না।
        </p>
      ) : (
        textField('slug', 'লিংকের নাম', {
          hint: 'ইংরেজি নাম থেকে নিজে তৈরি হয়। একবার যোগ করলে আর বদলানো যায় না।',
          placeholder: 'যেমন: plumber',
        })
      )}
      <Controller
        control={form.control}
        name="icon"
        render={({ field, fieldState }) => (
          <div className="flex flex-col gap-1.5">
            <p id={`${prefix}-icon`} className="text-sm font-medium">
              আইকন
            </p>
            <div role="group" aria-labelledby={`${prefix}-icon`} className="flex flex-wrap gap-2">
              {Object.entries(SKILL_ICONS).map(([name, { label }]) => (
                <button
                  key={name}
                  type="button"
                  aria-label={label}
                  title={label}
                  aria-pressed={field.value === name}
                  onClick={() => field.onChange(name)}
                  className={cn(
                    'flex size-11 items-center justify-center rounded-lg border outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                    field.value === name
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'bg-card text-primary hover:border-primary',
                  )}
                >
                  <SkillIcon name={name} className="size-5" />
                </button>
              ))}
            </div>
            {fieldState.error ? (
              <p className="text-sm text-destructive">{fieldState.error.message}</p>
            ) : null}
          </div>
        )}
      />
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {textField('commissionRateBps', 'কমিশনের হার (%)', {
          inputMode: 'decimal',
          placeholder: 'যেমন: ১২.৫',
          hint: 'খালি রাখলে সেটিংয়ের সাধারণ হার চলবে। নতুন হার শুধু এর পরে নিশ্চিত হওয়া কাজে লাগবে।',
        })}
        {textField('sortOrder', 'সাজানোর ক্রম', {
          inputMode: 'numeric',
          hint: 'ছোট সংখ্যা তালিকায় আগে দেখায়।',
        })}
      </div>
      <FormError message={formError} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11 px-5" disabled={pending}>
          {pending ? 'জমা হচ্ছে…' : saved ? 'সংরক্ষণ করুন' : 'বিভাগ যোগ করুন'}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-5"
          disabled={pending}
          onClick={onClose}
        >
          বাতিল
        </Button>
      </div>
    </form>
  );
}
