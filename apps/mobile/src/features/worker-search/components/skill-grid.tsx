import type { Skill } from '@/contracts';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors, radius, spacing } from '@/theme';
import { allServicesImage, skillImage } from '@/theme/images';

import { SkillIcon } from './skill-icon';

/**
 * "কাজের বিভাগ": four per row, each opens the worker list for that skill. With `onPickAll`, a
 * last "সব সেবা" tile opens the list without a skill.
 */
export function SkillGrid({
  skills,
  onPick,
  onPickAll,
}: {
  skills: Skill[];
  onPick: (skill: Skill) => void;
  onPickAll?: () => void;
}) {
  return (
    <View style={styles.grid}>
      {skills.map((skill) => {
        const photo = skill.imageUrl ? { uri: skill.imageUrl } : skillImage(skill.slug);
        return (
          <Tile
            key={skill.id}
            label={skill.nameBn}
            accessibilityLabel={`${skill.nameBn} খুঁজুন`}
            onPress={() => onPick(skill)}
          >
            {photo ? (
              <Image source={photo} style={styles.photo} contentFit="contain" />
            ) : (
              <SkillIcon name={skill.icon} color={colors.primary} size={28} />
            )}
          </Tile>
        );
      })}
      {onPickAll ? (
        <Tile label="সব সেবা" accessibilityLabel="সব মিস্ত্রী দেখুন" onPress={onPickAll}>
          <Image source={allServicesImage} style={styles.photo} contentFit="contain" />
        </Tile>
      ) : null}
    </View>
  );
}

function Tile({
  label,
  accessibilityLabel,
  onPress,
  children,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
    >
      <View style={styles.icon}>{children}</View>
      <Text variant="caption" weight="medium" style={styles.label} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
  cell: { width: '25%', alignItems: 'center', gap: spacing.xs, paddingHorizontal: 2 },
  icon: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: { width: 48, height: 48 },
  label: { textAlign: 'center' },
  pressed: { opacity: 0.7 },
});
