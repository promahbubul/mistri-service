import {
  WORKER_MAX_AREAS,
  WORKER_MAX_SKILLS,
  buildAreaTree,
  type Area,
  type AreaNode,
} from '@/contracts';
import { Controller } from 'react-hook-form';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Text } from '@/components/ui/text';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { useAreas, useSkills } from '@/features/worker-search/hooks';
import { toApiError } from '@/lib/api-error';
import { colors, spacing } from '@/theme';

import type { ProfileControl } from '../schemas';

import { ChoiceChips, ChoiceCount, type Choice } from './choice-chips';

const descendants = (node: AreaNode): Area[] =>
  node.children.flatMap((child) => [child, ...descendants(child)]);

/**
 * Step 1: what work, and where. `onEngineerChosen` says whether an ENGINEER skill is chosen
 * (the form then holds the engineer details); `canAddEngineer` is false when editing a profile
 * that has none (that needs the certificate, which only an application carries).
 */
export function WorkStep({
  control,
  onEngineerChosen,
  canAddEngineer = true,
}: {
  control: ProfileControl;
  onEngineerChosen?: (chosen: boolean) => void;
  canAddEngineer?: boolean;
}) {
  const skills = useSkills();
  const areas = useAreas();

  if (skills.isPending || areas.isPending) {
    return <ActivityIndicator color={colors.primary} style={styles.loading} />;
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
    icon: (selected) => (
      <SkillIcon
        name={skill.icon}
        size={16}
        color={selected ? colors.primaryForeground : colors.primary}
      />
    ),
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
  // A place with smaller places inside gets its own group; the rest share one group.
  const tree = buildAreaTree(areas.data);
  const toChoice = (area: Area): Choice => ({ id: area.id, label: area.nameBn });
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
        <Text variant="label">কী কী কাজ করেন?</Text>
        <Controller
          control={control}
          name="skillIds"
          render={({ field, fieldState }) => (
            <>
              {skillGroups.map(({ key, title, choices }) => (
                <View key={key} style={styles.group}>
                  {skillGroups.length > 1 ? (
                    <Text variant="caption" color="textMuted">
                      {title}
                    </Text>
                  ) : null}
                  <ChoiceChips
                    choices={choices}
                    value={field.value}
                    onChange={(ids) => {
                      field.onChange(ids);
                      onEngineerChosen?.(ids.some((id) => engineerIds.has(id)));
                      // Marks it touched, so the message updates on every change from now on.
                      field.onBlur();
                    }}
                    max={WORKER_MAX_SKILLS}
                  />
                </View>
              ))}
              {engineerIds.size > 0 ? (
                <Text variant="caption" color="textMuted">
                  {canAddEngineer
                    ? 'ইঞ্জিনিয়ারিং বিভাগ বাছলে পরের ধাপে ডিগ্রির তথ্য আর সার্টিফিকেট লাগবে।'
                    : 'ইঞ্জিনিয়ারিং বিভাগ যোগ করতে ডিগ্রির সার্টিফিকেট লাগে। সাপোর্টে যোগাযোগ করুন।'}
                </Text>
              ) : null}
              <ChoiceCount
                count={field.value.length}
                max={WORKER_MAX_SKILLS}
                error={fieldState.error?.message}
              />
            </>
          )}
        />
      </Card>
      <Card>
        <Text variant="label">কোন কোন এলাকায় কাজ করতে যাবেন?</Text>
        <Controller
          control={control}
          name="areaIds"
          render={({ field, fieldState }) => (
            <>
              {areaGroups.map(({ key, title, choices }) => (
                <View key={key} style={styles.group}>
                  {title ? (
                    <Text variant="caption" color="textMuted">
                      {title}
                    </Text>
                  ) : null}
                  <ChoiceChips
                    choices={choices}
                    value={field.value}
                    onChange={(ids) => {
                      field.onChange(ids);
                      // Marks it touched, so the message updates on every change from now on.
                      field.onBlur();
                    }}
                    max={WORKER_MAX_AREAS}
                  />
                </View>
              ))}
              <ChoiceCount
                count={field.value.length}
                max={WORKER_MAX_AREAS}
                error={fieldState.error?.message}
              />
            </>
          )}
        />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: spacing.xl },
  group: { gap: spacing.xs },
});
