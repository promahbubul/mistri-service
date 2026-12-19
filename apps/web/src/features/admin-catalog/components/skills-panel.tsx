'use client';

import {
  SKILL_GROUP_LABELS,
  SKILL_GROUPS,
  toBanglaDigits,
  type AdminSkill,
  type SkillGroup,
} from '@/contracts';
import { Pencil, Plus, Shapes } from 'lucide-react';
import { useState } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { DeleteButton } from '@/components/form/delete-button';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { formatRate } from '@/features/commissions/format';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { toApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import { useAdminSkills, useDeleteSkill, useUpdateSkill } from '../hooks';

import { ActiveSwitch } from './active-switch';
import { SkillForm } from './skill-form';

/** "কাজের বিভাগ": every work category in display order, the switched-off ones too, by section. */
export function SkillsPanel() {
  const skills = useAdminSkills();

  if (skills.isPending) {
    return (
      <ul aria-busy className="grid gap-3 xl:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <li key={i} className="h-36 animate-pulse rounded-xl bg-muted" />
        ))}
        <li className="sr-only">বিভাগ আনা হচ্ছে…</li>
      </ul>
    );
  }
  if (!skills.data) {
    return (
      <ErrorState
        message={toApiError(skills.error).message}
        onRetry={() => void skills.refetch()}
        retrying={skills.isRefetching}
      />
    );
  }
  return (
    <div className="flex flex-col gap-8">
      {SKILL_GROUPS.map((group) => (
        <GroupSection key={group} group={group} skills={skills.data} />
      ))}
    </div>
  );
}

/** One section (মিস্ত্রী or ইঞ্জিনিয়ার) with its own "add" button. */
function GroupSection({ group, skills }: { group: SkillGroup; skills: readonly AdminSkill[] }) {
  const [adding, setAdding] = useState(false);
  const label = SKILL_GROUP_LABELS[group];
  const mine = skills.filter((skill) => skill.group === group);
  return (
    <section aria-labelledby={`skills-${group}`} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`skills-${group}`} className="text-lg font-semibold">
          {label} ({toBanglaDigits(mine.length)})
        </h2>
        <Button className="h-11 px-5" onClick={() => setAdding(true)}>
          <Plus aria-hidden />
          নতুন {label} বিভাগ
        </Button>
      </div>
      <FormDialog open={adding} onOpenChange={setAdding} title={`নতুন ${label} বিভাগ`}>
        <SkillForm skills={skills} group={group} onClose={() => setAdding(false)} />
      </FormDialog>
      {mine.length === 0 ? (
        <EmptyState icon={Shapes} title={`এখনো কোনো ${label} বিভাগ নেই`} />
      ) : (
        <ul className="grid items-start gap-3 xl:grid-cols-2">
          {mine.map((skill) => (
            <SkillRow key={skill.id} skill={skill} skills={skills} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** One category. "বদলান" opens the form in a window over the list. */
function SkillRow({ skill, skills }: { skill: AdminSkill; skills: readonly AdminSkill[] }) {
  const [editing, setEditing] = useState(false);
  const update = useUpdateSkill();
  const remove = useDeleteSkill();
  return (
    <li className="flex flex-col gap-2 rounded-xl bg-card shadow-soft p-4">
      <div className={cn('flex items-center gap-3', !skill.isActive && 'opacity-60')}>
        <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary/10 text-primary">
          {skill.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- Cloudinary sizes it
            <img src={skill.imageUrl} alt="" className="size-full object-cover" />
          ) : (
            <SkillIcon name={skill.icon} className="size-6" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold break-words">{skill.nameBn}</h3>
          <p className="text-sm break-words text-muted-foreground">
            {skill.nameEn} · {skill.slug}
          </p>
        </div>
      </div>
      <p className="text-sm">
        কমিশন:{' '}
        {skill.commissionRateBps === null ? 'সাধারণ হার' : formatRate(skill.commissionRateBps)} ·
        ক্রম: {toBanglaDigits(skill.sortOrder)}
        {skill.isRemote ? ' · অনলাইনেও কাজ হয়' : ''}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ActiveSwitch
          name={skill.nameBn}
          isActive={skill.isActive}
          offNote="বন্ধ করলে মিস্ত্রী খোঁজা, বুকিং আর শপের তালিকায় এই বিভাগ দেখাবে না। আগের বুকিং আর মিস্ত্রীদের তথ্য থেকে যাবে।"
          onSave={(isActive) => update.mutateAsync({ id: skill.id, body: { isActive } })}
        >
          <span className="flex items-center gap-1">
            <Button
              variant="outline"
              className="h-11 px-4"
              aria-label={`${skill.nameBn} বদলান`}
              onClick={() => setEditing(true)}
            >
              <Pencil aria-hidden />
              বদলান
            </Button>
            <DeleteButton
              name={skill.nameBn}
              note="বিভাগটা একেবারে মুছে যাবে। কোনো মিস্ত্রী, বুকিং বা পণ্যে থাকলে মোছা যায় না, শুধু বন্ধ রাখা যায়।"
              onDelete={() => remove.mutateAsync(skill.id)}
            />
          </span>
        </ActiveSwitch>
      </div>
      <FormDialog
        open={editing}
        onOpenChange={setEditing}
        title="বিভাগ বদলান"
        description={skill.nameBn}
      >
        <SkillForm skill={skill} skills={skills} onClose={() => setEditing(false)} />
      </FormDialog>
    </li>
  );
}
