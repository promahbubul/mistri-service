import { Wrench } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { colors, radius, spacing } from '@/theme';

/** Logo and name at the top of the login and register screens. */
export function BrandHeader() {
  return (
    <View style={styles.brand}>
      <View style={styles.logo}>
        <Wrench size={28} color={colors.primaryForeground} />
      </View>
      <Text variant="title" color="primary">
        মিস্ত্রী ২৪/৭
      </Text>
      <Text color="textMuted">যাচাই করা মিস্ত্রী, ঘরে বসেই</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg },
  logo: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
});
