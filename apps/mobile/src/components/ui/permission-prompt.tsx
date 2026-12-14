import { Image } from 'expo-image';
import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, radius, spacing } from '@/theme';

import { Button } from './button';
import { Text } from './text';

export interface PermissionPromptProps {
  visible: boolean;
  /** A picture from `images.system`. */
  image: number;
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Says why the app needs a permission before the phone's own dialog asks for it, so people
 * know what they are agreeing to. Slides up from the bottom.
 */
export function PermissionPrompt({
  visible,
  image,
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
}: PermissionPromptProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <Image
            source={image}
            style={styles.image}
            contentFit="contain"
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
          <Text variant="title" style={styles.center} accessibilityRole="header">
            {title}
          </Text>
          <Text color="textMuted" style={styles.center}>
            {body}
          </Text>
          <View style={styles.buttons}>
            <Button title={confirmLabel} variant="primary" fullWidth onPress={onConfirm} />
            <Button title="এখন না" variant="ghost" fullWidth onPress={onCancel} />
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.sm,
    alignItems: 'center',
  },
  image: { width: 160, height: 160, marginBottom: spacing.xs },
  center: { textAlign: 'center' },
  buttons: { alignSelf: 'stretch', gap: spacing.xs, marginTop: spacing.sm },
});
