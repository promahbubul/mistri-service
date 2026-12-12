'use client';

import {
  WORKER_MAX_AREAS,
  WORKER_MAX_SKILLS,
  buildAreaTree,
  type Area,
  type AreaNode,
} from '@mistri/shared';
import { Controller } from 'react-hook-form';

import { ErrorState } from '@/components/feedback/error-state';
import { Card, CardContent } from '@/components/ui/card';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { useAreas, useSkills } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';

import type { ProfileForm } from '../schemas';

import { ChoiceChips, ChoiceCount, type Choice } from './choice-chips';

const descendants = (node: AreaNode): Area[] =>
  node.children.flatMap((child) => [child, ...descendants(child)]);
const toChoice = (area: Area): Choice => ({ id: area.id, label: area.nameBn });

/** Step 1: what work, and where. */
export function WorkStep({ form }: { form: ProfileForm }) {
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

  const skillChoices: Choice[] = skills.data.map((skill) => ({
    id: skill.id,
    label: skill.nameBn,
    icon: <SkillIcon name={skill.icon} className="size-4 text-primary" />,
  }));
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
                <ChoiceChips
                  label="কাজের বিভাগ"
                  choices={skillChoices}
                  value={field.value}
                  onChange={(ids) => {
                    field.onChange(ids);
                    // Marks it touched, so the message updates on every change from now on.
                    field.onBlur();
                  }}
                  max={WORKER_MAX_SKILLS}
                />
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
