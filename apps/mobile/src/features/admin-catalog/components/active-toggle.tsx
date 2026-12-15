import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { ConfirmSheet } from '@/components/confirm-sheet';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { colors, spacing } from '@/theme';

/** Switching on happens at once; switching off says first what it means and asks. */
export function ActiveToggle({
  name,
  isActive,
  offNote,
  onSave,
}: {
  name: string;
  isActive: boolean;
  offNote: string;
  onSave: (isActive: boolean) => Promise<unknown>;
}) {
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (next: boolean) => {
    setSaving(true);
    setError(null);
    try {
      await onSave(next);
      setAsking(false);
    } catch (caught) {
      setError(toApiError(caught).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.toggle}>
      <Switch
        value={isActive}
        disabled={saving}
        onValueChange={(next) => (next ? void save(true) : setAsking(true))}
        accessibilityLabel={`${name} চালু`}
        trackColor={{ true: colors.primary, false: colors.border }}
        thumbColor={colors.card}
      />
      <Text variant="caption" color="textMuted">
        {isActive ? 'চালু' : 'বন্ধ'}
      </Text>
      {error && !asking ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
      {asking ? (
        <ConfirmSheet
          title={`${name} বন্ধ করবেন?`}
          confirm="হ্যাঁ, বন্ধ করুন"
          danger
          pending={saving}
          formError={error}
          onConfirm={() => void save(false)}
          onClose={() => !saving && setAsking(false)}
        >
          <Text>{offNote}</Text>
        </ConfirmSheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ toggle: { alignItems: 'center', gap: spacing.xs } });
