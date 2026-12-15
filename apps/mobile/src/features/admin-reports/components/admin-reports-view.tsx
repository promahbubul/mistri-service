import {
  REPORT_COLUMNS,
  REPORT_TYPE_LABELS,
  REPORT_TYPES,
  toBanglaDigits,
  type ReportType,
} from '@/contracts';
import {
  CalendarCheck,
  ChartColumn,
  Download,
  HandCoins,
  Wrench,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormError } from '@/components/form/form-error';
import { TextField } from '@/components/form/text-field';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { toApiError } from '@/lib/api-error';
import { toAsciiDigits } from '@/lib/search';
import { colors, radius, spacing } from '@/theme';

import { useDownloadReport } from '../hooks';
import {
  checkRange,
  periodRange,
  REPORT_PERIOD_LABELS,
  REPORT_PERIODS,
  type DateRange,
} from '../ranges';

/** `covers` follows REPORT_DATE_FIELDS: which rows the dates pick. */
const REPORTS: Record<ReportType, { icon: LucideIcon; covers: string }> = {
  bookings: { icon: CalendarCheck, covers: 'এই সময়ে যেসব বুকিং হয়েছে' },
  commissions: { icon: HandCoins, covers: 'এই সময়ে যেসব কমিশন হিসাবে উঠেছে' },
  workers: { icon: Wrench, covers: 'এই সময়ে যেসব মিস্ত্রী অনুমোদন পেয়েছেন' },
  earnings: { icon: ChartColumn, covers: 'এই সময়ে নিশ্চিত হওয়া কাজের হিসাব, প্রতি মাসে এক সারি' },
};

/** Dates are shown in Bangla digits and may be typed in either. */
const shown = (date: string) => toBanglaDigits(date);
const typed = (text: string) => toAsciiDigits(text).trim();

/** The admin's "রিপোর্ট": choose a report and its dates, then save or share it as Excel. */
export function AdminReportsView() {
  const [now] = useState(() => new Date());
  const [type, setType] = useState<ReportType>('bookings');
  const [range, setRange] = useState<DateRange>(() => periodRange('THIS_MONTH', now));
  const [done, setDone] = useState(false);
  const download = useDownloadReport();
  const { query, errors } = checkRange(range);

  const changeRange = (next: DateRange) => {
    setRange(next);
    setDone(false);
    download.reset();
  };

  return (
    <Screen>
      <BackButton fallback="/admin-more" />
      <Text variant="title">রিপোর্ট</Text>

      <Text variant="heading">কোন রিপোর্ট</Text>
      {REPORT_TYPES.map((value) => {
        const { icon: Icon, covers } = REPORTS[value];
        const selected = type === value;
        return (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled: download.isPending }}
            disabled={download.isPending}
            onPress={() => {
              setType(value);
              setDone(false);
              download.reset();
            }}
            style={[styles.report, selected && styles.reportSelected]}
          >
            <View style={[styles.icon, selected && styles.iconSelected]}>
              <Icon size={20} color={selected ? colors.primaryForeground : colors.primary} />
            </View>
            <View style={styles.flex}>
              <Text variant="label" weight="semibold">
                {REPORT_TYPE_LABELS[value]}
              </Text>
              <Text variant="caption" color="textMuted">
                {covers}
              </Text>
            </View>
          </Pressable>
        );
      })}

      <Text variant="heading">কোন সময়ের</Text>
      <View style={styles.wrap}>
        {REPORT_PERIODS.map((period) => {
          const dates = periodRange(period, now);
          return (
            <Chip
              key={period}
              label={REPORT_PERIOD_LABELS[period]}
              selected={range.from === dates.from && range.to === dates.to}
              disabled={download.isPending}
              onPress={() => changeRange(dates)}
            />
          );
        })}
      </View>
      <View style={styles.dates}>
        <View style={styles.flex}>
          <TextField
            label="শুরুর তারিখ"
            placeholder="২০২৬-১২-০১"
            keyboardType="numbers-and-punctuation"
            value={shown(range.from)}
            error={errors.from}
            editable={!download.isPending}
            onChangeText={(text) => changeRange({ ...range, from: typed(text) })}
          />
        </View>
        <View style={styles.flex}>
          <TextField
            label="শেষের তারিখ"
            placeholder="২০২৬-১২-৩১"
            keyboardType="numbers-and-punctuation"
            value={shown(range.to)}
            error={errors.to}
            editable={!download.isPending}
            onChangeText={(text) => changeRange({ ...range, to: typed(text) })}
          />
        </View>
      </View>
      <Text variant="caption" color="textMuted">
        তারিখ বছর-মাস-দিন করে লিখুন।
      </Text>

      <Card>
        <Text variant="heading">ফাইলে যা থাকবে</Text>
        <View style={styles.wrap}>
          {REPORT_COLUMNS[type].map(({ key, header }) => (
            <View key={key} style={styles.column}>
              <Text variant="caption">{header}</Text>
            </View>
          ))}
        </View>
        {type === 'workers' ? (
          <Text variant="caption" color="danger">
            এই ফাইলে মিস্ত্রীদের ফোন নম্বর থাকে। সাবধানে রাখুন, বাইরের কাউকে পাঠাবেন না।
          </Text>
        ) : null}
        <FormError message={download.isError ? toApiError(download.error).message : null} />
        {done ? (
          <Text variant="caption" color="primary">
            {`${REPORT_TYPE_LABELS[type]} রিপোর্ট তৈরি হয়েছে।`}
          </Text>
        ) : null}
        <Button
          title={download.isPending ? 'তৈরি হচ্ছে…' : 'Excel ফাইল নিন'}
          icon={<Download size={18} color={colors.primaryForeground} />}
          fullWidth
          loading={download.isPending}
          disabled={!query}
          onPress={() => {
            if (!query) return;
            setDone(false);
            download.mutate({ type, query }, { onSuccess: () => setDone(true) });
          }}
        />
        <Text variant="caption" color="textMuted">
          ফাইল তৈরি হলে ফোনের শেয়ার মেনু খুলবে। সেখান থেকে Files বা Drive-এ সেভ করুন, বা পাঠান।
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  report: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  reportSelected: { borderColor: colors.primary },
  icon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  iconSelected: { backgroundColor: colors.primary },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  dates: { flexDirection: 'row', gap: spacing.sm },
  column: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
});
