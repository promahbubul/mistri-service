import {
  PORTFOLIO_CAPTION_MAX_LENGTH,
  PORTFOLIO_MAX_ITEMS,
  toBanglaDigits,
  type PortfolioItem,
} from '@/contracts';
import type { ImagePickerAsset } from 'expo-image-picker';
import { Image } from 'expo-image';
import { Camera, ImageIcon, Images, PlayCircle, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { TextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { usePermissions } from '@/features/permissions/permission-provider';
import { pickPhoto, type PhotoSource } from '@/lib/upload';
import { colors, radius, spacing } from '@/theme';

import { useAddPortfolioItem, useDeletePortfolioItem } from '../hooks';

const LIMIT_MESSAGE = `সর্বোচ্চ ${toBanglaDigits(PORTFOLIO_MAX_ITEMS)}টা ছবি বা ভিডিও রাখা যায়। নতুন দিতে আগে একটা মুছুন।`;

function Preview({ uri, video, label }: { uri: string; video: boolean; label: string }) {
  if (video) {
    return (
      <View style={[styles.media, styles.video]} accessibilityLabel={label}>
        <PlayCircle size={32} color={colors.primaryForeground} />
      </View>
    );
  }
  return (
    <Image source={{ uri }} style={styles.media} contentFit="cover" accessibilityLabel={label} />
  );
}

/** One photo or video; the bin asks once more before deleting. */
function Tile({ item }: { item: PortfolioItem }) {
  const remove = useDeletePortfolioItem();
  const [confirming, setConfirming] = useState(false);
  const label = item.caption ?? (item.mediaType === 'VIDEO' ? 'কাজের ভিডিও' : 'কাজের ছবি');

  return (
    <View style={styles.tile}>
      <Preview uri={item.url} video={item.mediaType === 'VIDEO'} label={label} />
      {item.caption ? (
        <Text variant="caption" numberOfLines={2}>
          {item.caption}
        </Text>
      ) : null}
      {confirming ? (
        <View style={styles.confirm}>
          <Text variant="caption" color="danger">
            মুছে ফেলবেন?
          </Text>
          <Button
            title="হ্যাঁ, মুছুন"
            variant="danger"
            onPress={() => remove.mutate(item.id, { onSettled: () => setConfirming(false) })}
          />
          <Button title="না" variant="outline" onPress={() => setConfirming(false)} />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} মুছুন`}
          onPress={() => setConfirming(true)}
          style={styles.bin}
          hitSlop={6}
        >
          <Trash2 size={18} color={colors.danger} />
        </Pressable>
      )}
      {remove.isError ? (
        <Text variant="caption" color="danger">
          {toApiError(remove.error).message}
        </Text>
      ) : null}
    </View>
  );
}

/** "কাজের ছবি ও ভিডিও": what customers see on the profile, up to PORTFOLIO_MAX_ITEMS. */
export function PortfolioSection({ items }: { items: PortfolioItem[] }) {
  const add = useAddPortfolioItem();
  const [draft, setDraft] = useState<ImagePickerAsset | null>(null);
  const [caption, setCaption] = useState('');
  const [pickError, setPickError] = useState<string | null>(null);
  const full = items.length >= PORTFOLIO_MAX_ITEMS;
  const captionTooLong = caption.length > PORTFOLIO_CAPTION_MAX_LENGTH;

  const { ensureCamera } = usePermissions();
  const choose = async (source: PhotoSource) => {
    // Explains the camera first, or points to Settings; the gallery needs no permission.
    if (source === 'camera' && !(await ensureCamera())) return;
    setPickError(null);
    add.reset();
    try {
      const asset = await pickPhoto(source, { allowVideo: true });
      if (asset) setDraft(asset);
    } catch (error) {
      setPickError(toApiError(error).message);
    }
  };

  const cancel = () => {
    setDraft(null);
    setCaption('');
    add.reset();
  };

  const save = () => {
    if (!draft || captionTooLong) return;
    add.mutate({ asset: draft, caption }, { onSuccess: cancel });
  };

  const addError =
    add.error && toApiError(add.error).code === 'PORTFOLIO_LIMIT_REACHED'
      ? LIMIT_MESSAGE
      : add.error
        ? toApiError(add.error).message
        : null;

  return (
    <Card>
      <View style={styles.head}>
        <Images size={20} color={colors.primary} />
        <Text variant="heading" style={styles.flex}>
          কাজের ছবি ও ভিডিও
        </Text>
        <Text variant="caption" color="textMuted">
          {toBanglaDigits(items.length)}/{toBanglaDigits(PORTFOLIO_MAX_ITEMS)}
        </Text>
      </View>
      <Text variant="caption" color="textMuted">
        আগের কাজের ভালো ছবি দিলে গ্রাহক সহজে ভরসা পান। ভিডিও mp4, ৫০ MB পর্যন্ত।
      </Text>

      {items.length > 0 ? (
        <View style={styles.grid}>
          {items.map((item) => (
            <Tile key={item.id} item={item} />
          ))}
        </View>
      ) : (
        <Text color="textMuted" style={styles.empty}>
          এখনো কোনো ছবি দেননি।
        </Text>
      )}

      {draft ? (
        <View style={styles.draft}>
          <Text variant="label">নতুন {draft.type === 'video' ? 'ভিডিও' : 'ছবি'}</Text>
          <View style={styles.draftPreview}>
            <Preview uri={draft.uri} video={draft.type === 'video'} label="বাছাই করা ফাইল" />
          </View>
          <TextField
            label="ক্যাপশন (ইচ্ছা হলে)"
            placeholder="যেমন: বাসার নতুন ওয়্যারিং"
            value={caption}
            onChangeText={setCaption}
            error={
              captionTooLong
                ? `${toBanglaDigits(PORTFOLIO_CAPTION_MAX_LENGTH)} অক্ষরের বেশি লেখা যাবে না`
                : undefined
            }
          />
          {addError ? (
            <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
              {addError}
            </Text>
          ) : null}
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button
                title="বাতিল"
                variant="outline"
                fullWidth
                disabled={add.isPending}
                onPress={cancel}
              />
            </View>
            <View style={styles.flex}>
              <Button
                title={add.isPending ? 'আপলোড হচ্ছে…' : 'যোগ করুন'}
                fullWidth
                loading={add.isPending}
                onPress={save}
              />
            </View>
          </View>
        </View>
      ) : full ? (
        <Text variant="caption" color="textMuted">
          {LIMIT_MESSAGE}
        </Text>
      ) : (
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button
              title="ছবি তুলুন"
              variant="outline"
              fullWidth
              icon={<Camera size={18} color={colors.text} />}
              onPress={() => void choose('camera')}
            />
          </View>
          <View style={styles.flex}>
            <Button
              title="গ্যালারি"
              variant="outline"
              fullWidth
              icon={<ImageIcon size={18} color={colors.text} />}
              onPress={() => void choose('library')}
            />
          </View>
        </View>
      )}
      {pickError ? (
        <Text variant="caption" color="danger">
          {pickError}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { width: '31%', gap: spacing.xs },
  media: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.md,
    backgroundColor: colors.muted,
  },
  video: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.text },
  bin: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    padding: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: colors.card,
  },
  confirm: { gap: spacing.xs },
  empty: { paddingVertical: spacing.sm },
  draft: {
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  draftPreview: { width: 140 },
  row: { flexDirection: 'row', gap: spacing.sm },
});
