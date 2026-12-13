import type { Skill } from '@mistri/shared';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors, radius, spacing } from '@/theme';

import { SkillIcon } from './skill-icon';

/** "কাজের বিভাগ": four per row, each opens the worker list for that skill. */
export function SkillGrid({ skills, onPick }: { skills: Skill[]; onPick: (skill: Skill) => void }) {
  return (
    <View style={styles.grid}>
      {skills.map((skill) => (
        <Pressable
          key={skill.id}
          accessibilityRole="button"
          accessibilityLabel={`${skill.nameBn} খুঁজুন`}
          onPress={() => onPick(skill)}
          style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
        >
          <View style={styles.icon}>
            <SkillIcon name={skill.icon} color={colors.primary} />
          </View>
          <Text variant="caption" weight="medium" style={styles.label} numberOfLines={2}>
            {skill.nameBn}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
  cell: { width: '25%', alignItems: 'center', gap: spacing.xs, paddingHorizontal: 2 },
  icon: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { textAlign: 'center' },
  pressed: { opacity: 0.7 },
});
