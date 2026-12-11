import {
  WORKER_MAX_AREAS,
  WORKER_MAX_SKILLS,
  buildAreaTree,
  type Area,
  type AreaNode,
} from '@mistri/shared';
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

/** Step 1: what work, and where. */
export function WorkStep({ control }: { control: ProfileControl }) {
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

  const skillChoices: Choice[] = skills.data.map((skill) => ({
    id: skill.id,
    label: skill.nameBn,
    icon: (selected) => (
      <SkillIcon
        name={skill.icon}
        size={16}
        color={selected ? colors.primaryForeground : colors.primary}
      />
    ),
  }));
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
              <ChoiceChips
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
