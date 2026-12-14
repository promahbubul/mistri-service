import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useMyWorkerProfile } from '@/features/worker-dashboard/hooks';
import { spacing } from '@/theme';

import { ProductShelf } from './product-shelf';

/**
 * A worker's shop starts with the products of their own skills (decision 0006 §3), above the full
 * list. Only an extra: when something fails, the full list is enough.
 */
export function MySkillShelves({ onSeeAll }: { onSeeAll: (skillId: number) => void }) {
  const skills = useMyWorkerProfile().data?.skills ?? [];
  if (skills.length === 0) return null;
  return (
    <View style={styles.shelves}>
      {skills.map((skill) => (
        <ProductShelf
          key={skill.id}
          title={`আপনার কাজের জন্য: ${skill.nameBn}`}
          skillId={skill.id}
          onSeeAll={() => onSeeAll(skill.id)}
        />
      ))}
      <Text variant="heading" accessibilityRole="header">
        সব পণ্য
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ shelves: { gap: spacing.md } });
