import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { MIN_TOUCH_SIZE } from '@/theme';

interface AuthFooterLinkProps {
  question: string;
  action: string;
  onPress: () => void;
}

/** "অ্যাকাউন্ট নেই? নিবন্ধন করুন" at the bottom of the login and register screens. */
export function AuthFooterLink({ question, action, onPress }: AuthFooterLinkProps) {
  return (
    <View style={styles.row}>
      <Text color="textMuted">{question}</Text>
      <Pressable accessibilityRole="link" onPress={onPress} style={styles.link}>
        <Text color="primary" weight="semibold">
          {action}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    marginTop: 'auto',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  link: { minHeight: MIN_TOUCH_SIZE, justifyContent: 'center' },
});
