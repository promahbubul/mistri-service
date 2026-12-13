import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme';

import { Text } from './text';

/** A person's photo, or the first letter of the name when there is none. */
export function Avatar({
  uri,
  name,
  size = 64,
}: {
  uri: string | null;
  name: string;
  size?: number;
}) {
  const box = { width: size, height: size, borderRadius: radius.lg };
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={box}
        contentFit="cover"
        accessibilityLabel={`${name}-এর ছবি`}
        transition={150}
      />
    );
  }
  return (
    <View style={[styles.fallback, box]} accessibilityLabel={`${name}-এর ছবি নেই`}>
      <Text variant="title" color="primary">
        {name.trim().charAt(0) || '?'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
