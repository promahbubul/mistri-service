import {
  AREA_TYPE_LABELS,
  SKILL_GROUP_LABELS,
  SKILL_GROUPS,
  toBanglaDigits,
  type AdminArea,
  type AdminSkill,
  type SkillGroup,
} from '@/contracts';
import { Image } from 'expo-image';
import type { UseQueryResult } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { MapPinned, Pencil, Plus, Shapes, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { BackButton } from '@/components/ui/back-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Text } from '@/components/ui/text';
import { formatRate } from '@/features/commissions/components/commission-card';
import { SkillIcon } from '@/features/worker-search/components/skill-icon';
import { toApiError } from '@/lib/api-error';
import { colors, radius, spacing } from '@/theme';

import { adminAreaRows } from '../areas';
import { useAdminAreas, useAdminSkills, useUpdateArea, useUpdateSkill } from '../hooks';

import { ActiveToggle } from './active-toggle';
import { AreaSheet } from './area-sheet';
import { SkillSheet } from './skill-sheet';

type Tab = 'skills' | 'areas';
const TABS = [
  ['skills', 'কাজের বিভাগ'],
  ['areas', 'এলাকা'],
] as const;

/** The form sheet: open for a new one (no item) or for one that exists. */
type Editing<T> = { item?: T; group?: SkillGroup } | null;

/**
 * "বিভাগ ও এলাকা": what customers can book, and where. The tab lives in the address. Nothing can
 * be deleted, only switched off: old bookings and workers point at it.
 */
export function AdminCatalogView() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const tab: Tab = params.tab === 'areas' ? 'areas' : 'skills';

  return (
    <Screen>
      <BackButton fallback="/admin-more" />
      <Text variant="title">বিভাগ ও এলাকা</Text>
      <SegmentedControl
        options={TABS}
        value={tab}
        onChange={(next) => router.setParams({ tab: next })}
      />
      {tab === 'skills' ? <SkillsPanel /> : <AreasPanel />}
    </Screen>
  );
}

function SkillsPanel() {
  const skills = useAdminSkills();
  const [editing, setEditing] = useState<Editing<AdminSkill>>(null);
  return (
    <Loaded
      query={skills}
      empty={{ icon: Shapes, title: 'এখনো কোনো বিভাগ নেই' }}
      add={
        <View style={styles.addRow}>
          {SKILL_GROUPS.map((group) => (
            <Button
              key={group}
              title={`নতুন ${SKILL_GROUP_LABELS[group]} বিভাগ`}
              variant={group === 'MISTRI' ? 'primary' : 'outline'}
              icon={
                <Plus
                  size={18}
                  color={group === 'MISTRI' ? colors.primaryForeground : colors.text}
                />
              }
              onPress={() => setEditing({ group })}
            />
          ))}
        </View>
      }
      sheet={
        editing && skills.data ? (
          <SkillSheet
            skill={editing.item}
            skills={skills.data}
            group={editing.group}
            onClose={() => setEditing(null)}
          />
        ) : null
      }
    >
      {(data) =>
        SKILL_GROUPS.map((group) => {
          const mine = data.filter((skill) => skill.group === group);
          return (
            <View key={group} style={styles.group}>
              <Text variant="heading">{`${SKILL_GROUP_LABELS[group]} (${toBanglaDigits(mine.length)})`}</Text>
              {mine.length === 0 ? (
                <Text color="textMuted">{`এখনো কোনো ${SKILL_GROUP_LABELS[group]} বিভাগ নেই`}</Text>
              ) : (
                mine.map((skill) => (
                  <SkillRow
                    key={skill.id}
                    skill={skill}
                    onEdit={() => setEditing({ item: skill })}
                  />
                ))
              )}
            </View>
          );
        })
      }
    </Loaded>
  );
}

function SkillRow({ skill, onEdit }: { skill: AdminSkill; onEdit: () => void }) {
  const update = useUpdateSkill();
  return (
    <View style={styles.row}>
      <EditArea label={`${skill.nameBn} বদলান`} onPress={onEdit} off={!skill.isActive}>
        <View style={styles.icon}>
          {skill.imageUrl ? (
            <Image source={{ uri: skill.imageUrl }} style={styles.picture} contentFit="cover" />
          ) : (
            <SkillIcon name={skill.icon} size={22} color={colors.primary} />
          )}
        </View>
        <View style={styles.text}>
          <Text variant="label" weight="semibold">
            {skill.nameBn}
          </Text>
          <Text variant="caption" color="textMuted">{`${skill.nameEn} · ${skill.slug}`}</Text>
          <Text variant="caption">
            {`কমিশন: ${skill.commissionRateBps === null ? 'সাধারণ হার' : formatRate(skill.commissionRateBps)} · ক্রম: ${toBanglaDigits(skill.sortOrder)}${skill.isRemote ? ' · অনলাইনেও কাজ হয়' : ''}`}
          </Text>
        </View>
      </EditArea>
      <ActiveToggle
        name={skill.nameBn}
        isActive={skill.isActive}
        offNote="বন্ধ করলে মিস্ত্রী খোঁজা, বুকিং আর শপের তালিকায় এই বিভাগ দেখাবে না। আগের বুকিং আর মিস্ত্রীদের তথ্য থেকে যাবে।"
        onSave={(isActive) => update.mutateAsync({ id: skill.id, body: { isActive } })}
      />
    </View>
  );
}

function AreasPanel() {
  const areas = useAdminAreas();
  const [editing, setEditing] = useState<Editing<AdminArea>>(null);
  return (
    <Loaded
      query={areas}
      empty={{ icon: MapPinned, title: 'এখনো কোনো এলাকা নেই' }}
      add={
        <Button
          title="নতুন এলাকা"
          icon={<Plus size={18} color={colors.primaryForeground} />}
          onPress={() => setEditing({})}
        />
      }
      sheet={
        editing && areas.data ? (
          <AreaSheet area={editing.item} areas={areas.data} onClose={() => setEditing(null)} />
        ) : null
      }
    >
      {(data) =>
        adminAreaRows(data).map(({ area, depth }) => (
          <View key={area.id} style={INDENT[Math.min(depth, INDENT.length - 1)]}>
            <AreaRow area={area} areas={data} onEdit={() => setEditing({ item: area })} />
          </View>
        ))
      }
    </Loaded>
  );
}

function AreaRow({
  area,
  areas,
  onEdit,
}: {
  area: AdminArea;
  areas: readonly AdminArea[];
  onEdit: () => void;
}) {
  const update = useUpdateArea();
  const hasAreasInside = areas.some((other) => other.parentId === area.id && other.isActive);
  return (
    <View style={styles.row}>
      <EditArea label={`${area.nameBn} বদলান`} onPress={onEdit} off={!area.isActive}>
        <View style={styles.text}>
          <Text variant="label" weight="semibold">
            {area.nameBn}
          </Text>
          <View style={styles.meta}>
            <Badge label={AREA_TYPE_LABELS[area.type]} tone="neutral" />
            {area.nameEn ? (
              <Text variant="caption" color="textMuted">
                {area.nameEn}
              </Text>
            ) : null}
          </View>
        </View>
      </EditArea>
      <ActiveToggle
        name={area.nameBn}
        isActive={area.isActive}
        offNote={`বন্ধ করলে খোঁজা, বুকিং আর অর্ডারের তালিকায় এই এলাকা দেখাবে না।${
          hasAreasInside ? ' ভেতরের এলাকাগুলো চালু থাকবে, দরকার হলে সেগুলো আলাদা করে বন্ধ করুন।' : ''
        }`}
        onSave={(isActive) => update.mutateAsync({ id: area.id, body: { isActive } })}
      />
    </View>
  );
}

/** The row's text opens the form; the switch beside it is separate. */
function EditArea({
  label,
  onPress,
  off,
  children,
}: {
  label: string;
  onPress: () => void;
  off: boolean;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.edit, off && styles.off, pressed && styles.pressed]}
    >
      {children}
      <Pencil size={16} color={colors.textMuted} />
    </Pressable>
  );
}

/** Loading, error and empty are the same for both lists. */
function Loaded<T>({
  query,
  empty,
  add,
  sheet,
  children,
}: {
  query: UseQueryResult<T[]>;
  empty: { icon: LucideIcon; title: string };
  add: ReactNode;
  sheet: ReactNode;
  children: (data: T[]) => ReactNode;
}) {
  if (query.isPending) {
    return (
      <ActivityIndicator
        color={colors.primary}
        style={styles.loading}
        accessibilityLabel="আনা হচ্ছে"
      />
    );
  }
  if (!query.data) {
    return (
      <ErrorState
        message={toApiError(query.error).message}
        onRetry={() => void query.refetch()}
        retrying={query.isRefetching}
      />
    );
  }
  return (
    <>
      {add}
      {query.data.length === 0 ? (
        <EmptyState icon={empty.icon} title={empty.title} />
      ) : (
        children(query.data)
      )}
      {sheet}
    </>
  );
}

const INDENT = [undefined, { marginLeft: spacing.lg }, { marginLeft: spacing.lg * 2 }] as const;

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  edit: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  off: { opacity: 0.55 },
  pressed: { opacity: 0.7 },
  icon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    overflow: 'hidden',
  },
  picture: { width: '100%', height: '100%' },
  addRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  group: { gap: spacing.sm },
  text: { flex: 1, gap: 2 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
});
