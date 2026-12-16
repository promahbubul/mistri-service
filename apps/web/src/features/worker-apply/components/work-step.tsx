'use client';

import {
  WORKER_MAX_AREAS,
  WORKER_MAX_SKILLS,
  buildAreaTree,
  type Area,
  type AreaNode,
} from '@/contracts';
import { Controller } from 'react-hook-form';

import { ErrorState } from '@/components/feedback/error-state';
import { Card, CardContent } from '@/components/ui/card';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { useAreas, useSkills } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';

import { emptyEngineerForm, type ProfileForm } from '../schemas';

import { ChoiceChips, ChoiceCount, type Choice } from './choice-chips';

const descendants = (node: AreaNode): Area[] =>
  node.children.flatMap((child) => [child, ...descendants(child)]);
const toChoice = (area: Area): Choice => ({ id: area.id, label: area.nameBn });

/**
 * Step 1: what work, and where. Choosing an ENGINEER skill opens the engineer details (step 2);
 * `canAddEngineer` is false when editing a profile that has none (that needs the certificate,
 * which only an application carries).
 */
export function WorkStep({
  form,
  canAddEngineer = true,
}: {
  form: ProfileForm;
  canAddEngineer?: boolean;
}) {
  const skills = useSkills();
  const areas = useAreas();

  if (skills.isPending || areas.isPending) {
    return <div aria-busy className="h-64 animate-pulse rounded-xl bg-muted" />;
  }
  if (skills.isError || areas.isError) {
    return (
      <ErrorState
        message={toApiError(skills.error ?? areas.error).message}
        onRetry={() => {
          void skills.refetch();
          void areas.refetch();
        }}
      />
    );
  }

  const toSkillChoice = (skill: (typeof skills.data)[number]): Choice => ({
    id: skill.id,
    label: skill.nameBn,
    icon: <SkillIcon name={skill.icon} className="size-4 text-primary" />,
  });
  const skillGroups = [
    {
      key: 'mistri',
      title: 'মিস্ত্রীর কাজ',
      choices: skills.data.filter((skill) => skill.group !== 'ENGINEER').map(toSkillChoice),
    },
    {
      key: 'engineer',
      title: 'ইঞ্জিনিয়ারিং',
      choices: skills.data.filter((skill) => skill.group === 'ENGINEER').map(toSkillChoice),
    },
  ].filter((group) => group.choices.length > 0);
  const engineerIds = new Set(
    skills.data.filter((skill) => skill.group === 'ENGINEER').map((skill) => skill.id),
  );
  /** The engineer details are in the form only while an ENGINEER skill is chosen. */
  const syncEngineer = (ids: number[]) => {
    const wanted = ids.some((id) => engineerIds.has(id));
    const current = form.getValues('engineer');
    if (wanted && !current && canAddEngineer) form.setValue('engineer', emptyEngineerForm);
    if (!wanted && current) form.setValue('engineer', null);
  };
  // A place with smaller places inside gets its own group; the rest share one group.
  const tree = buildAreaTree(areas.data);
  const areaGroups = [
    ...tree
      .filter((root) => root.children.length > 0)
      .map((root) => ({
        key: String(root.id),
        title: root.nameBn as string | null,
        choices: [root, ...descendants(root)].map(toChoice),
      })),
    {
      key: 'other',
      title: null,
      choices: tree.filter((root) => root.children.length === 0).map(toChoice),
    },
  ].filter((group) => group.choices.length > 0);

  return (
    <>
      <Card>
        <CardContent className="flex flex-col gap-3">
          <h3 className="font-semibold">কী কী কাজ করেন?</h3>
          <Controller
            control={form.control}
            name="skillIds"
            render={({ field, fieldState }) => (
              <>
                {skillGroups.map(({ key, title, choices }) => (
                  <div key={key} className="flex flex-col gap-1.5">
                    {skillGroups.length > 1 ? (
                      <p className="text-sm text-muted-foreground">{title}</p>
                    ) : null}
                    <ChoiceChips
                      label={title}
                      choices={choices}
                      value={field.value}
                      onChange={(ids) => {
                        field.onChange(ids);
                        syncEngineer(ids);
                        // Marks it touched, so the message updates on every change from now on.
                        field.onBlur();
                      }}
                      max={WORKER_MAX_SKILLS}
                    />
                  </div>
                ))}
                {engineerIds.size > 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {canAddEngineer
                      ? 'ইঞ্জিনিয়ারিং বিভাগ বাছলে পরের ধাপে ডিগ্রির তথ্য আর সার্টিফিকেট লাগবে।'
                      : 'ইঞ্জিনিয়ারিং বিভাগ যোগ করতে ডিগ্রির সার্টিফিকেট লাগে। সাপোর্টে যোগাযোগ করুন।'}
                  </p>
                ) : null}
                <ChoiceCount
                  id="skillIds-message"
                  count={field.value.length}
                  max={WORKER_MAX_SKILLS}
                  error={fieldState.error?.message}
                />
              </>
            )}
          />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="flex flex-col gap-3">
          <h3 className="font-semibold">কোন কোন এলাকায় কাজ করতে যাবেন?</h3>
          <Controller
            control={form.control}
            name="areaIds"
            render={({ field, fieldState }) => (
              <>
                {areaGroups.map(({ key, title, choices }) => (
                  <div key={key} className="flex flex-col gap-1.5">
                    {title ? <p className="text-sm text-muted-foreground">{title}</p> : null}
                    <ChoiceChips
                      label={title ?? 'অন্যান্য এলাকা'}
                      choices={choices}
                      value={field.value}
                      onChange={(ids) => {
                        field.onChange(ids);
                        field.onBlur();
                      }}
                      max={WORKER_MAX_AREAS}
                    />
                  </div>
                ))}
                <ChoiceCount
                  id="areaIds-message"
                  count={field.value.length}
                  max={WORKER_MAX_AREAS}
                  error={fieldState.error?.message}
                />
              </>
            )}
          />
        </CardContent>
      </Card>
    </>
  );
}
