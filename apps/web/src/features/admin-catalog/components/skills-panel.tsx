'use client';

import { toBanglaDigits, type AdminSkill } from '@/contracts';
import { Pencil, Plus, Shapes } from 'lucide-react';
import { useState } from 'react';

import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/dialog';
import { formatRate } from '@/features/commissions/format';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { toApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import { useAdminSkills, useUpdateSkill } from '../hooks';

import { ActiveSwitch } from './active-switch';
import { SkillForm } from './skill-form';

/** "কাজের বিভাগ": every work category in display order, the switched-off ones too. */
export function SkillsPanel() {
  const skills = useAdminSkills();
  const [adding, setAdding] = useState(false);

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
    <div className="flex flex-col gap-4">
      <Button className="h-11 w-fit px-5" onClick={() => setAdding(true)}>
        <Plus aria-hidden />
        নতুন বিভাগ
      </Button>
      <FormDialog open={adding} onOpenChange={setAdding} title="নতুন বিভাগ">
        <SkillForm skills={skills.data} onClose={() => setAdding(false)} />
      </FormDialog>
      {skills.data.length === 0 ? (
        <EmptyState icon={Shapes} title="এখনো কোনো বিভাগ নেই" />
      ) : (
        <ul className="grid items-start gap-3 xl:grid-cols-2">
          {skills.data.map((skill) => (
            <SkillRow key={skill.id} skill={skill} skills={skills.data} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** One category. "বদলান" opens the form in a window over the list. */
function SkillRow({ skill, skills }: { skill: AdminSkill; skills: readonly AdminSkill[] }) {
  const [editing, setEditing] = useState(false);
  const update = useUpdateSkill();
  return (
    <li className="flex flex-col gap-2 rounded-xl border bg-card p-4">
      <div className={cn('flex items-center gap-3', !skill.isActive && 'opacity-60')}>
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <SkillIcon name={skill.icon} className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold break-words">{skill.nameBn}</h2>
          <p className="text-sm break-words text-muted-foreground">
            {skill.nameEn} · {skill.slug}
          </p>
        </div>
      </div>
      <p className="text-sm">
        কমিশন:{' '}
        {skill.commissionRateBps === null ? 'সাধারণ হার' : formatRate(skill.commissionRateBps)} ·
        ক্রম: {toBanglaDigits(skill.sortOrder)}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ActiveSwitch
          name={skill.nameBn}
          isActive={skill.isActive}
          offNote="বন্ধ করলে মিস্ত্রী খোঁজা, বুকিং আর শপের তালিকায় এই বিভাগ দেখাবে না। আগের বুকিং আর মিস্ত্রীদের তথ্য থেকে যাবে।"
          onSave={(isActive) => update.mutateAsync({ id: skill.id, body: { isActive } })}
        >
          <Button
            variant="outline"
            className="h-11 px-4"
            aria-label={`${skill.nameBn} বদলান`}
            onClick={() => setEditing(true)}
          >
            <Pencil aria-hidden />
            বদলান
          </Button>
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
