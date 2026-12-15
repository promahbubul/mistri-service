import {
  AUDIT_ENTITIES,
  AUDIT_ENTITY_LABELS,
  auditActionLabel,
  dhakaDateOf,
  ROLE_LABELS,
  type AuditEntity,
  type AuditLog,
} from '@/contracts';
import { router } from 'expo-router';
import { ChevronDown, History } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AdminFilterSheet, AdminList, AdminRow } from '@/components/admin-list';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { OptionRow, SheetSection } from '@/components/ui/filter-controls';
import { Text } from '@/components/ui/text';
import { formatDateTime } from '@/lib/format';
import { colors, spacing } from '@/theme';

import type { AuditFilter } from '../api';
import { actionsOf, auditChanges, entityHref, entityIdLabel } from '../entries';
import { useAuditLogs } from '../hooks';

const NO_FILTER: AuditFilter = { day: '' };
const DAY_MS = 24 * 60 * 60 * 1000;

/** The log only looks back: today and yesterday are what a phone asks for. */
function dayOptions(): readonly (readonly [string, string])[] {
  const now = Date.now();
  return [
    ['', 'সব দিন'],
    [dhakaDateOf(new Date(now)), 'আজ'],
    [dhakaDateOf(new Date(now - DAY_MS)), 'গতকাল'],
  ];
}

/** An older entry may name something the contract no longer has. */
const isKnown = (entity: string): entity is AuditEntity =>
  Object.hasOwn(AUDIT_ENTITY_LABELS, entity);
const entityLabel = (entity: string) => (isKnown(entity) ? AUDIT_ENTITY_LABELS[entity] : entity);
const nameOf = (actor: { name: string | null }) => actor.name ?? 'নাম দেওয়া নেই';

/** The admin's "অডিট লগ": who changed what, newest first. Read only. */
export function AdminAuditListView() {
  const [filter, setFilter] = useState(NO_FILTER);
  // The api knows people only by id; the name comes from the entry that was pressed.
  const [actorName, setActorName] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const list = useAuditLogs(filter);
  const days = dayOptions();
  const dayLabel = days.find(([value]) => value === filter.day)?.[1];

  const summary = [
    filter.entity && AUDIT_ENTITY_LABELS[filter.entity],
    filter.entity &&
      filter.entityId &&
      entityIdLabel({ entity: filter.entity, entityId: filter.entityId }),
    filter.action && auditActionLabel(filter.action),
    filter.actorId && actorName,
    filter.day && dayLabel,
  ].filter(Boolean);
  const count = [filter.entity, filter.action, filter.actorId, filter.day].filter(Boolean).length;

  return (
    <AdminList
      title="অডিট লগ"
      back="/admin-more"
      list={list}
      keyOf={(log) => log.id}
      renderItem={(log) => (
        <AuditRow
          log={log}
          onActor={(actor) => {
            setActorName(actor.name);
            setFilter({ ...NO_FILTER, actorId: actor.id });
          }}
          onRecord={(record) => setFilter({ ...NO_FILTER, ...record })}
        />
      )}
      filter={{ count, onOpen: () => setSheetOpen(true) }}
      summary={summary.length > 0 ? summary.join(' · ') : undefined}
      onClear={() => setFilter(NO_FILTER)}
      filtered={count > 0}
      empty={{
        icon: History,
        title: 'কোনো কাজের হিসাব নেই',
        description: 'অ্যাডমিন বা ব্যবহারকারী কিছু বদলালে এখানে দেখা যাবে।',
      }}
      overlay={
        <AdminFilterSheet
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          onReset={() => setFilter(NO_FILTER)}
          active={count > 0}
        >
          <SheetSection title="দিন">
            {days.map(([value, label]) => (
              <OptionRow
                key={label}
                label={label}
                selected={filter.day === value}
                onPress={() => setFilter({ ...filter, day: value })}
              />
            ))}
          </SheetSection>
          <SheetSection title="কিসের ওপর">
            <OptionRow
              label="সব কিছু"
              selected={filter.entity === undefined}
              onPress={() =>
                setFilter({ ...filter, entity: undefined, entityId: undefined, action: undefined })
              }
            />
            {AUDIT_ENTITIES.map((entity) => (
              <OptionRow
                key={entity}
                label={AUDIT_ENTITY_LABELS[entity]}
                selected={filter.entity === entity}
                onPress={() =>
                  setFilter({
                    ...filter,
                    entity,
                    entityId: undefined,
                    action: actionsOf(entity).find((action) => action === filter.action),
                  })
                }
              />
            ))}
          </SheetSection>
          {filter.entity ? (
            // Every action at once is too long a list for a phone: it opens once the kind is chosen.
            <SheetSection title="কোন কাজ">
              <OptionRow
                label="সব কাজ"
                selected={filter.action === undefined}
                onPress={() => setFilter({ ...filter, action: undefined })}
              />
              {actionsOf(filter.entity).map((action) => (
                <OptionRow
                  key={action}
                  label={auditActionLabel(action)}
                  selected={filter.action === action}
                  onPress={() => setFilter({ ...filter, action })}
                />
              ))}
            </SheetSection>
          ) : null}
        </AdminFilterSheet>
      }
    />
  );
}

interface RowProps {
  log: AuditLog;
  onActor: (actor: { id: string; name: string }) => void;
  onRecord: (record: { entity: AuditEntity; entityId: string }) => void;
}

/** One line of the log; what changed opens below it. */
function AuditRow(props: RowProps) {
  const { log } = props;
  const [open, setOpen] = useState(false);
  const action = auditActionLabel(log.action);

  return (
    <AdminRow>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${action}: বিস্তারিত`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.head}
      >
        <View style={styles.flex}>
          <View style={styles.titleLine}>
            <Text variant="label" style={styles.shrink}>
              {action}
            </Text>
            <Badge label={entityLabel(log.entity)} tone="neutral" />
          </View>
          <Text variant="caption">
            {log.actor ? `${nameOf(log.actor)} · ${ROLE_LABELS[log.actor.role]}` : 'সিস্টেম'}
          </Text>
          <Text variant="caption" color="textMuted">
            {formatDateTime(log.createdAt)}
          </Text>
        </View>
        <ChevronDown
          size={20}
          color={colors.textMuted}
          style={open ? styles.flipped : undefined}
          aria-hidden
        />
      </Pressable>
      {open ? <Details {...props} /> : null}
    </AdminRow>
  );
}

function Details({ log, onActor, onRecord }: RowProps) {
  const changes = auditChanges(log);
  const href = entityHref(log);
  const { actor, entity, entityId } = log;

  return (
    <View style={styles.details}>
      {changes.length === 0 ? (
        <Text variant="caption" color="textMuted">
          এই কাজে কোনো তথ্য বদলায়নি।
        </Text>
      ) : (
        changes.map(({ key, label, before, after }) => (
          <View key={key}>
            <Text variant="caption" color="textMuted">
              {label}
            </Text>
            <Text>
              {before !== undefined && after !== undefined ? (
                <>
                  {before}
                  {' → '}
                  <Text variant="label">{after}</Text>
                </>
              ) : (
                (after ?? `${before} (আগের তথ্য)`)
              )}
            </Text>
          </View>
        ))
      )}
      <View style={styles.facts}>
        <Fact label={entityLabel(entity)}>
          {href ? (
            <Pressable accessibilityRole="link" hitSlop={6} onPress={() => router.push(href)}>
              <Text variant="caption" color="primary">
                পাতাটা খুলুন
              </Text>
            </Pressable>
          ) : (
            <Text variant="caption" color="textMuted">
              {entityIdLabel(log)}
            </Text>
          )}
        </Fact>
        <Fact label="IP ঠিকানা">
          <Text variant="caption" color="textMuted">
            {log.ip ?? 'জানা নেই'}
          </Text>
        </Fact>
        <Fact label="ব্রাউজার বা অ্যাপ">
          <Text variant="caption" color="textMuted" style={styles.shrink}>
            {log.userAgent ?? 'জানা নেই'}
          </Text>
        </Fact>
      </View>
      <View style={styles.actions}>
        {actor ? (
          <Button
            title="এই ব্যক্তির সব কাজ"
            variant="outline"
            onPress={() => onActor({ id: actor.id, name: nameOf(actor) })}
          />
        ) : null}
        {isKnown(entity) ? (
          <Button
            title="এটার পুরো ইতিহাস"
            variant="outline"
            onPress={() => onRecord({ entity, entityId })}
          />
        ) : null}
      </View>
    </View>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.fact}>
      <Text variant="caption" color="textMuted">
        {label}:
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  flex: { flex: 1, gap: spacing.xs },
  shrink: { flexShrink: 1 },
  titleLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  flipped: { transform: [{ rotate: '180deg' }] },
  details: {
    gap: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  facts: { gap: spacing.xs },
  fact: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
