import { toBanglaDigits, type UploadPurpose } from '@/contracts';
import { Image } from 'expo-image';
import { Camera, ImageIcon, X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useUploadPhoto } from '@/features/worker-apply/hooks';
import { toApiError } from '@/lib/api-error';
import { usePermissions } from '@/features/permissions/permission-provider';
import { pickPhoto, type PhotoSource } from '@/lib/upload';
import { colors, radius, spacing } from '@/theme';

import type { FormPhoto } from '../schemas';

/** Several photos (booking request, before or after the work), each uploaded once picked. */
export function PhotoListField({
  label,
  hint,
  purpose,
  value,
  onChange,
  max,
  error,
}: {
  label: string;
  hint?: string;
  purpose: UploadPurpose;
  value: FormPhoto[];
  onChange: (photos: FormPhoto[]) => void;
  max: number;
  error?: string;
}) {
  const upload = useUploadPhoto(purpose);
  const [pickError, setPickError] = useState<string | null>(null);
  const full = value.length >= max;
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
      if (asset) upload.mutate(asset, { onSuccess: (photo) => onChange([...value, photo]) });
    } catch (pickFailure) {
      setPickError(toApiError(pickFailure).message);
    }
  };

  return (
    <View style={styles.field}>
      <Text variant="label">{label}</Text>
      {value.length > 0 || upload.isPending ? (
        <View style={styles.grid}>
          {value.map((photo, i) => (
            <View key={photo.key} style={styles.thumb}>
              <Image
                source={{ uri: photo.uri }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                accessibilityLabel={`ছবি ${toBanglaDigits(i + 1)}`}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`ছবি ${toBanglaDigits(i + 1)} সরান`}
                onPress={() => onChange(value.filter((p) => p.key !== photo.key))}
                style={styles.remove}
                hitSlop={8}
              >
                <X size={14} color={colors.primaryForeground} />
              </Pressable>
            </View>
          ))}
          {upload.isPending ? (
            <View style={[styles.thumb, styles.busy]}>
              <ActivityIndicator color={colors.primary} accessibilityLabel="আপলোড হচ্ছে" />
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={styles.actions}>
        <View style={styles.flex}>
          <Button
            title="ছবি তুলুন"
            variant="outline"
            fullWidth
            disabled={upload.isPending || full}
            icon={<Camera size={18} color={colors.text} />}
            onPress={() => void choose('camera')}
          />
        </View>
        <View style={styles.flex}>
          <Button
            title="গ্যালারি"
            variant="outline"
            fullWidth
            disabled={upload.isPending || full}
            icon={<ImageIcon size={18} color={colors.text} />}
            onPress={() => void choose('library')}
          />
        </View>
      </View>
      <Text
        variant="caption"
        color={message ? 'danger' : 'textMuted'}
        accessibilityLiveRegion={message ? 'polite' : 'none'}
      >
        {message ??
          `${hint ? `${hint} ` : ''}${toBanglaDigits(value.length)}/${toBanglaDigits(max)}টা ছবি`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  thumb: {
    width: 88,
    height: 88,
    overflow: 'hidden',
    borderRadius: radius.md,
    backgroundColor: colors.muted,
  },
  busy: { alignItems: 'center', justifyContent: 'center' },
  remove: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    width: 24,
    height: 24,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.text,
  },
  actions: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
