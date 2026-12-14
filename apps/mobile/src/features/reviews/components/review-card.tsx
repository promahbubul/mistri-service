import {
  canReview,
  createReviewBodySchema,
  REVIEW_COMMENT_MAX_LENGTH,
  toBanglaDigits,
  type Booking,
  type CreateReviewBody,
  type CreateReviewData,
} from '@/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { Star } from 'lucide-react-native';
import { useState } from 'react';
import { useController, useForm, type Control } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { FormTextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { applyApiError } from '@/features/auth/errors';
import { colors, MIN_TOUCH_SIZE } from '@/theme';

import { useCreateReview, useGivenReview } from '../hooks';

const RATING_WORDS = ['খুব খারাপ', 'খারাপ', 'মোটামুটি', 'ভালো', 'খুব ভালো'] as const;

/** The customer rates the worker of a finished job; nothing once the time for it is over. */
export function ReviewCard({ booking }: { booking: Booking }) {
  const [openedAt] = useState(() => new Date());
  const given = useGivenReview(booking.id);
  if (!booking.worker || !canReview(booking, openedAt)) return null;
  if (given) {
    return (
      <Card>
        <Text variant="heading">আপনার রেটিং</Text>
        {given === 'ALREADY_GIVEN' ? (
          <Text>এই কাজের রেটিং আপনি আগেই দিয়েছেন। ধন্যবাদ।</Text>
        ) : (
          <>
            <View
              accessible
              accessibilityLabel={`${toBanglaDigits(given.rating)} তারা`}
              style={styles.row}
            >
              {RATING_WORDS.map((word, i) => (
                <Star
                  key={word}
                  size={22}
                  color={colors.action}
                  fill={i < given.rating ? colors.action : 'transparent'}
                />
              ))}
            </View>
            {given.comment ? <Text>{given.comment}</Text> : null}
            <Text color="textMuted">রেটিং দেওয়ার জন্য ধন্যবাদ।</Text>
          </>
        )}
      </Card>
    );
  }
  return (
    <Card>
      <Text variant="heading">কাজ কেমন হলো?</Text>
      <Text color="textMuted">
        {booking.worker.name ?? 'মিস্ত্রী'}-কে রেটিং দিন। অন্য গ্রাহকরা আপনার নামের প্রথম অংশ, রেটিং আর
        মন্তব্য দেখবেন।
      </Text>
      <ReviewForm bookingId={booking.id} />
    </Card>
  );
}

function ReviewForm({ bookingId }: { bookingId: string }) {
  const create = useCreateReview(bookingId);
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, setError } = useForm<CreateReviewBody, unknown, CreateReviewData>({
    resolver: zodResolver(createReviewBodySchema),
    // 0 = no star chosen yet, which the schema refuses.
    defaultValues: { rating: 0, comment: '' },
  });

  const submit = handleSubmit((values) => {
    setFormError(null);
    create.mutate(values, {
      onError: (error) => setFormError(applyApiError(error, ['rating', 'comment'], setError)),
    });
  });

  return (
    <>
      <StarField control={control} />
      <FormTextField
        control={control}
        name="comment"
        label="মন্তব্য (ইচ্ছা হলে)"
        multiline
        textAlignVertical="top"
        numberOfLines={3}
        maxLength={REVIEW_COMMENT_MAX_LENGTH}
      />
      <FormError message={formError} />
      <Button
        title="রেটিং দিন"
        variant="action"
        fullWidth
        loading={create.isPending}
        onPress={() => void submit()}
      />
    </>
  );
}

function StarField({ control }: { control: Control<CreateReviewBody, unknown, CreateReviewData> }) {
  const { field, fieldState } = useController({ control, name: 'rating' });
  return (
    <View>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="কত তারা দেবেন">
        {RATING_WORDS.map((word, i) => {
          const value = i + 1;
          return (
            <Pressable
              key={word}
              accessibilityRole="radio"
              accessibilityLabel={`${toBanglaDigits(value)} তারা, ${word}`}
              accessibilityState={{ checked: field.value === value }}
              onPress={() => field.onChange(value)}
              style={styles.star}
            >
              <Star
                size={32}
                color={colors.action}
                fill={value <= field.value ? colors.action : 'transparent'}
              />
            </Pressable>
          );
        })}
      </View>
      {field.value > 0 ? <Text variant="label">{RATING_WORDS[field.value - 1]}</Text> : null}
      {fieldState.error ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {fieldState.error.message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  star: {
    width: MIN_TOUCH_SIZE,
    height: MIN_TOUCH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
