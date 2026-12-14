import { Image } from 'expo-image';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { Text } from '@/components/ui/text';
import { colors, radius, spacing } from '@/theme';

export interface PromoBanner {
  key: string;
  image: number;
  title: string;
  subtitle: string;
  onPress: () => void;
}

/** Wide photo cards on the customer home screen, swiped one at a time, with dots below. */
export function PromoBanners({ banners }: { banners: PromoBanner[] }) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  // The screen pads both sides by spacing.md.
  const cardWidth = width - spacing.md * 2;

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / (cardWidth + spacing.sm));
    if (next !== index) setIndex(next);
  };

  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + spacing.sm}
        decelerationRate="fast"
        onScroll={onScroll}
        scrollEventThrottle={32}
        contentContainerStyle={styles.row}
      >
        {banners.map((banner) => (
          <Pressable
            key={banner.key}
            accessibilityRole="button"
            accessibilityLabel={banner.title}
            onPress={banner.onPress}
            style={({ pressed }) => [styles.card, { width: cardWidth }, pressed && styles.pressed]}
          >
            <Image source={banner.image} style={StyleSheet.absoluteFill} contentFit="cover" />
            <View style={styles.caption}>
              <Text variant="heading" color="primaryForeground">
                {banner.title}
              </Text>
              <Text variant="caption" color="primaryForeground">
                {banner.subtitle}
              </Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      {banners.length > 1 ? (
        <View style={styles.dots}>
          {banners.map((banner, i) => (
            <View key={banner.key} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  row: { gap: spacing.sm },
  card: {
    aspectRatio: 16 / 7,
    borderRadius: radius.lg,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    backgroundColor: colors.muted,
  },
  caption: {
    backgroundColor: colors.scrim,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xs },
  dot: { width: 6, height: 6, borderRadius: radius.full, backgroundColor: colors.border },
  dotActive: { width: 18, backgroundColor: colors.primary },
  pressed: { opacity: 0.9 },
});
