'use client';

import { formatTaka, toBanglaDigits } from '@/contracts';
import type { ReactNode } from 'react';
import { useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAreas, useSkills } from '@/features/worker-search/hooks';

import { applyFormSchema, engineerFormSchema, type ApplyForm } from '../schemas';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="whitespace-pre-line">{value}</dd>
    </div>
  );
}

function Section({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">{title}</h3>
          <Button type="button" variant="ghost" onClick={onEdit} aria-label={`${title} বদলান`}>
            বদলান
          </Button>
        </div>
        <dl className="flex flex-col gap-2">{children}</dl>
      </CardContent>
    </Card>
  );
}

/** Step 4: everything on one screen before it is sent. */
export function ReviewStep({ form, onEdit }: { form: ApplyForm; onEdit: (step: number) => void }) {
  const values = useWatch({ control: form.control });
  const skills = useSkills();
  const areas = useAreas();
  const names = (
    ids: (number | undefined)[] | undefined,
    list: { id: number; nameBn: string }[] = [],
  ) =>
    list
      .filter((item) => ids?.includes(item.id))
      .map((item) => item.nameBn)
      .join(', ') || '—';

  const rate = applyFormSchema.shape.dailyRate.safeParse(values.dailyRate ?? '');
  const years = applyFormSchema.shape.experienceYears.safeParse(values.experienceYears ?? '');
  const nid = applyFormSchema.shape.nidNumber.safeParse(values.nidNumber ?? '');
  const engineer = values.engineer;
  const fee = engineerFormSchema.shape.consultationFee.safeParse(engineer?.consultationFee ?? '');
  const photos = [
    { photo: values.nidFront, label: 'NID-এর সামনের ছবি' },
    { photo: values.nidBack, label: 'NID-এর পেছনের ছবি' },
    { photo: values.avatar, label: 'আপনার ছবি' },
  ];

  return (
    <>
      <Section title="কাজ ও এলাকা" onEdit={() => onEdit(0)}>
        <Row label="কাজের বিভাগ" value={names(values.skillIds, skills.data)} />
        <Row label="কাজের এলাকা" value={names(values.areaIds, areas.data)} />
      </Section>
      <Section title="অভিজ্ঞতা ও মজুরি" onEdit={() => onEdit(1)}>
        <Row label="অভিজ্ঞতা" value={years.success ? `${toBanglaDigits(years.data)} বছর` : '—'} />
        <Row
          label="দৈনিক মজুরি"
          value={
            rate.success && rate.data !== null ? `${formatTaka(rate.data)}/দিন` : 'আলোচনা সাপেক্ষে'
          }
        />
        {values.contractNote ? <Row label="চুক্তিতে কাজ" value={values.contractNote} /> : null}
        {values.training ? <Row label="প্রশিক্ষণ" value={values.training} /> : null}
        {values.bio ? <Row label="নিজের সম্পর্কে" value={values.bio} /> : null}
      </Section>
      {engineer ? (
        <Section title="ইঞ্জিনিয়ারিং যোগ্যতা" onEdit={() => onEdit(1)}>
          <Row
            label="ডিগ্রি"
            value={`${engineer.degree ?? ''}, ${engineer.institution ?? ''} (${toBanglaDigits(engineer.passingYear ?? '')})`}
          />
          {engineer.membershipNo ? <Row label="সদস্য নম্বর" value={engineer.membershipNo} /> : null}
          <Row
            label="পরামর্শ ফি"
            value={fee.success && fee.data !== null ? formatTaka(fee.data) : 'আলোচনা সাপেক্ষে'}
          />
          {engineer.certificate?.previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- a local blob: preview
            <img
              src={engineer.certificate.previewUrl}
              alt="ডিগ্রির সার্টিফিকেট"
              className="h-16 w-24 rounded-md bg-muted object-cover"
            />
          ) : null}
        </Section>
      ) : null}
      <Section title="পরিচয় যাচাই" onEdit={() => onEdit(2)}>
        <Row
          label="NID নম্বর"
          value={nid.success ? `শেষে …${toBanglaDigits(nid.data.slice(-4))}` : '—'}
        />
        <div className="flex flex-wrap gap-2">
          {photos.map(({ photo, label }) =>
            photo?.previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local blob: preview
              <img
                key={label}
                src={photo.previewUrl}
                alt={label}
                className="h-16 w-24 rounded-md bg-muted object-cover"
              />
            ) : null,
          )}
        </div>
      </Section>
      <p className="text-sm text-muted-foreground">
        জমা দেওয়ার পর অ্যাডমিন আপনার NID আর তথ্য যাচাই করবেন, দরকার হলে ফোন করবেন। অনুমোদন পেলে আপনার
        মিস্ত্রী আইডি দেওয়া হবে আর গ্রাহকরা আপনাকে খুঁজে পাবেন।
      </p>
    </>
  );
}
