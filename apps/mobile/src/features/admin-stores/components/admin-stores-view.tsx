import { formatPhoneLocal, toBanglaDigits, type Store } from '@/contracts';
import { Pencil, Plus, Store as StoreIcon } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppBar } from '@/components/ui/app-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { ActiveToggle } from '@/features/admin-catalog/components/active-toggle';
import { toApiError } from '@/lib/api-error';
import { colors, radius, spacing } from '@/theme';

import { useStores, useUpdateStore } from '../hooks';

import { StoreSheet } from './store-sheet';

/** The sheet: open for a new store (no store) or for one that exists. */
type Editing = { store?: Store } | null;

/**
 * "দোকান": where the shop's products come from, ours first. Stores never log in; staff only note
 * which store each product is from.
 */
export function AdminStoresView() {
  const stores = useStores();
  const [editing, setEditing] = useState<Editing>(null);

  return (
    <Screen>
      <AppBar fallback="/admin-more" title="দোকান" />
      {stores.isPending ? (
        <ActivityIndicator
          color={colors.primary}
          style={styles.loading}
          accessibilityLabel="দোকান আনা হচ্ছে"
        />
      ) : !stores.data ? (
        <ErrorState
          message={toApiError(stores.error).message}
          onRetry={() => void stores.refetch()}
          retrying={stores.isRefetching}
        />
      ) : (
        <>
          <Button
            title="নতুন দোকান"
            icon={<Plus size={18} color={colors.primaryForeground} />}
            onPress={() => setEditing({})}
          />
          {stores.data.length === 0 ? (
            <EmptyState icon={StoreIcon} title="এখনো কোনো দোকান নেই" />
          ) : (
            stores.data.map((store) => (
              <StoreRow key={store.id} store={store} onEdit={() => setEditing({ store })} />
            ))
          )}
        </>
      )}
      {editing ? <StoreSheet store={editing.store} onClose={() => setEditing(null)} /> : null}
    </Screen>
  );
}

function StoreRow({ store, onEdit }: { store: Store; onEdit: () => void }) {
  const update = useUpdateStore();
  const contact = [store.ownerName, store.phone && formatPhoneLocal(store.phone)]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${store.nameBn} বদলান`}
        onPress={onEdit}
        style={({ pressed }) => [
          styles.edit,
          !store.isActive && styles.off,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.text}>
          <View style={styles.title}>
            <Text variant="label" weight="semibold">
              {store.nameBn}
            </Text>
            {store.isOwn ? <Badge label="নিজের" tone="success" /> : null}
          </View>
          {contact ? (
            <Text variant="caption" color="textMuted">
              {contact}
            </Text>
          ) : null}
          {store.address ? (
            <Text variant="caption" color="textMuted">
              {store.address}
            </Text>
          ) : null}
          <Text variant="caption">{`${toBanglaDigits(store.productCount)}টি পণ্য`}</Text>
        </View>
        <Pencil size={16} color={colors.textMuted} />
      </Pressable>
      {store.isOwn ? (
        <Text variant="caption" color="textMuted" style={styles.always}>
          সবসময় চালু
        </Text>
      ) : (
        <ActiveToggle
          name={store.nameBn}
          isActive={store.isActive}
          offNote="বন্ধ করলে নতুন পণ্যে এই দোকান বাছা যাবে না। এর পণ্য আর আগের বিক্রির হিসাব থেকে যাবে।"
          onSave={(isActive) => update.mutateAsync({ id: store.id, body: { isActive } })}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  edit: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  off: { opacity: 0.55 },
  pressed: { opacity: 0.7 },
  text: { flex: 1, gap: 2 },
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  always: { width: 56, textAlign: 'center' },
});
