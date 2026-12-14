import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme';
import { images } from '@/theme/images';

import { Text } from './text';

/**
 * A person's photo. Without one: the first letter of the name, or for a worker the
 * silhouette picture (`placeholder="worker"`).
 */
export function Avatar({
  uri,
  name,
  size = 64,
  placeholder = 'letter',
}: {
  uri: string | null;
  name: string;
  size?: number;
  placeholder?: 'letter' | 'worker';
}) {
  const box = { width: size, height: size, borderRadius: radius.lg };
  if (uri || placeholder === 'worker') {
    return (
      <Image
        source={uri ? { uri } : images.placeholder.avatarWorker}
        style={[styles.photo, box]}
        contentFit="cover"
        accessibilityLabel={uri ? `${name}-এর ছবি` : `${name}-এর ছবি নেই`}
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
  photo: { backgroundColor: colors.primarySoft },
  fallback: { backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
