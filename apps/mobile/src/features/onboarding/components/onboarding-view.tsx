import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { colors, radius, spacing } from '@/theme';
import { images } from '@/theme/images';

import { markOnboardingSeen } from '../seen';

interface Slide {
  key: string;
  image: number;
  title: string;
  body: string;
}

const SLIDES: readonly Slide[] = [
  {
    key: 'find',
    image: images.onboarding.find,
    title: 'যাচাই করা মিস্ত্রী খুঁজুন',
    body: 'আপনার এলাকার NID যাচাই করা মিস্ত্রী। রেটিং আর আগের কাজ দেখে বেছে নিন।',
  },
  {
    key: 'track',
    image: images.onboarding.track,
    title: 'প্রতিটি ধাপ অ্যাপেই দেখুন',
    body: 'মিস্ত্রী ঠিক হওয়া থেকে কাজ শেষ হওয়া পর্যন্ত সব খবর এখানে পাবেন।',
  },
  {
    key: 'pay',
    image: images.onboarding.pay,
    title: 'কাজ দেখে টাকা দিন',
    body: 'কাজ শেষ হলে দেখে নিশ্চিত করুন, তারপর মিস্ত্রীকে রেটিং দিন।',
  },
  {
    key: 'worker-jobs',
    image: images.onboarding.workerJobs,
    title: 'আপনি কি মিস্ত্রী?',
    body: 'নিবন্ধন করুন, নিজের এলাকার কাজ সরাসরি ফোনে পান।',
  },
  {
    key: 'worker-earn',
    image: images.onboarding.workerEarn,
    title: 'আয়ের হিসাব হাতের মুঠোয়',
    body: 'কত কাজ করলেন, কত আয় হলো, কমিশন কত বাকি: সব এক জায়গায়।',
  },
];

/** Welcome slides on the first start, before login. "এড়িয়ে যান" or the last button ends them. */
export function OnboardingView() {
  const { width } = useWindowDimensions();
  // Measured, not read from the window: the slide area is what is left after the buttons.
  const [pageHeight, setPageHeight] = useState(0);
  // The picture takes what the title and text leave over, at most 440.
  const pictureHeight = Math.max(Math.min(pageHeight - 180, 440), 0);
  const pictureSize = { height: pictureHeight, width: (pictureHeight * 895) / 1120 };
  const list = useRef<FlatList<Slide>>(null);
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;

  const finish = () => {
    markOnboardingSeen();
    router.replace('/login');
  };

  const next = () => {
    if (last) {
      finish();
      return;
    }
    list.current?.scrollToIndex({ index: index + 1, animated: true });
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const current = Math.round(event.nativeEvent.contentOffset.x / width);
    if (current !== index) setIndex(current);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.top}>
        {last ? null : <Button title="এড়িয়ে যান" variant="ghost" onPress={finish} />}
      </View>
      <FlatList
        ref={list}
        style={styles.list}
        onLayout={(event) => setPageHeight(event.nativeEvent.layout.height)}
        data={SLIDES}
        keyExtractor={(slide) => slide.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={32}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width }]}>
            <View style={[styles.pictureBox, pictureSize]}>
              <Image
                source={item.image}
                style={styles.picture}
                contentFit="contain"
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
            </View>
            <Text variant="title" style={styles.center} accessibilityRole="header">
              {item.title}
            </Text>
            <Text color="textMuted" style={styles.center}>
              {item.body}
            </Text>
          </View>
        )}
      />
      <View style={styles.bottom}>
        <View style={styles.dots}>
          {SLIDES.map((slide, i) => (
            <View key={slide.key} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
        <Button
          title={last ? 'শুরু করুন' : 'পরের ধাপ'}
          variant={last ? 'action' : 'primary'}
          fullWidth
          onPress={next}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.card },
  top: {
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.sm,
  },
  list: { flex: 1 },
  slide: { flex: 1, paddingHorizontal: spacing.lg, gap: spacing.sm, justifyContent: 'center' },
  pictureBox: {
    alignSelf: 'center',
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  picture: { width: '100%', height: '100%' },
  center: { textAlign: 'center' },
  bottom: { padding: spacing.md, gap: spacing.md },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: radius.full, backgroundColor: colors.border },
  dotActive: { width: 22, backgroundColor: colors.primary },
});
