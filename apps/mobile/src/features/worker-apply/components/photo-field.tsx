import type { UploadPurpose } from '@/contracts';
import { Image } from 'expo-image';
import { Camera, ImageIcon, ImagePlus, RotateCcw } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { usePermissions } from '@/features/permissions/permission-provider';
import { pickPhoto, type PhotoSource, type UploadedPhoto } from '@/lib/upload';
import { colors, radius, spacing } from '@/theme';

import { useUploadPhoto } from '../hooks';

/** One photo: preview, "ছবি তুলুন" / "গ্যালারি", and the upload in the background. */
export function PhotoField({
  label,
  hint,
  purpose,
  value,
  currentUrl,
  onChange,
  error,
  shape = 'wide',
}: {
  label: string;
  hint?: string;
  purpose: UploadPurpose;
  value: UploadedPhoto | null;
  /** The saved photo, shown until a new one is picked. */
  currentUrl?: string | null;
  onChange: (photo: UploadedPhoto | null) => void;
  error?: string;
  /** wide for documents (NID card), square for a face photo. */
  shape?: 'wide' | 'square';
}) {
  const upload = useUploadPhoto(purpose);
  const shown = value?.uri ?? currentUrl;
  const [pickError, setPickError] = useState<string | null>(null);
  const message =
    pickError ?? (upload.error ? toApiError(upload.error).message : undefined) ?? error;

  const { ensureCamera } = usePermissions();
  const choose = async (source: PhotoSource) => {
    // Explains the camera first, or points to Settings; the gallery needs no permission.
    if (source === 'camera' && !(await ensureCamera())) return;
    setPickError(null);
    upload.reset();
    try {
      const asset = await pickPhoto(source);
      if (asset) upload.mutate(asset, { onSuccess: onChange });
    } catch (pickFailure) {
      setPickError(toApiError(pickFailure).message);
    }
  };

  return (
    <View style={styles.field}>
      <Text variant="label">{label}</Text>
      <View
        style={[
          styles.preview,
          shape === 'square' ? styles.square : styles.wide,
          message ? styles.previewError : null,
        ]}
        accessibilityLabel={shown ? `${label}: ছবি দেওয়া হয়েছে` : `${label}: ছবি দেওয়া হয়নি`}
      >
        {shown ? (
          <Image source={{ uri: shown }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <ImagePlus size={32} color={colors.textMuted} strokeWidth={1.5} />
        )}
        {upload.isPending ? (
          <View style={styles.busy}>
            <View style={styles.dim} />
            <ActivityIndicator color={colors.primaryForeground} />
            <Text variant="caption" color="primaryForeground">
              আপলোড হচ্ছে…
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.actions}>
        <View style={styles.flex}>
          <Button
            title="ছবি তুলুন"
            variant="outline"
            fullWidth
            disabled={upload.isPending}
            icon={<Camera size={18} color={colors.text} />}
            onPress={() => void choose('camera')}
          />
        </View>
        <View style={styles.flex}>
          <Button
            title={shown ? 'বদলান' : 'গ্যালারি'}
            variant="outline"
            fullWidth
            disabled={upload.isPending}
            icon={
              shown ? (
                <RotateCcw size={18} color={colors.text} />
              ) : (
                <ImageIcon size={18} color={colors.text} />
              )
            }
            onPress={() => void choose('library')}
          />
        </View>
      </View>
      {message || hint ? (
        <Text
          variant="caption"
          color={message ? 'danger' : 'textMuted'}
          accessibilityLiveRegion={message ? 'polite' : 'none'}
        >
          {message ?? hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  preview: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.muted,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  wide: { width: '100%', aspectRatio: 1.6 },
  square: { width: 120, height: 120 },
  previewError: { borderColor: colors.danger },
  busy: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: colors.text, opacity: 0.55 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
