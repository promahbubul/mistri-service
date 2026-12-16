import { formatTaka, toBanglaDigits } from '@/contracts';
import { Image } from 'expo-image';
import { useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useAreas, useSkills } from '@/features/worker-search/hooks';
import { colors, radius, spacing } from '@/theme';

import { applyFormSchema, engineerFormSchema, type ApplyControl } from '../schemas';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      <Text>{value}</Text>
    </View>
  );
}

function Section({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <View style={styles.sectionHead}>
        <Text variant="heading" style={styles.flex}>
          {title}
        </Text>
        <Button
          title="বদলান"
          variant="ghost"
          onPress={onEdit}
          accessibilityLabel={`${title} বদলান`}
        />
      </View>
      {children}
    </Card>
  );
}

/** Step 4: everything on one screen before it is sent. */
export function ReviewStep({
  control,
  onEdit,
}: {
  control: ApplyControl;
  onEdit: (step: number) => void;
}) {
  const values = useWatch({ control });
  const skills = useSkills();
  const areas = useAreas();
  const names = (
    ids: (number | undefined)[] | undefined,
    list: { id: number; nameBn: string }[] = [],
  ) =>
    list
      .filter((item) => ids?.includes(item.id))
      .map((item) => item.nameBn)
      .join(', ') || '—';

  const rate = applyFormSchema.shape.dailyRate.safeParse(values.dailyRate ?? '');
  const years = applyFormSchema.shape.experienceYears.safeParse(values.experienceYears ?? '');
  const nid = applyFormSchema.shape.nidNumber.safeParse(values.nidNumber ?? '');
  const engineer = values.engineer;
  const fee = engineerFormSchema.shape.consultationFee.safeParse(engineer?.consultationFee ?? '');

  return (
    <>
      <Section title="কাজ ও এলাকা" onEdit={() => onEdit(0)}>
        <Row label="কাজের বিভাগ" value={names(values.skillIds, skills.data)} />
        <Row label="কাজের এলাকা" value={names(values.areaIds, areas.data)} />
      </Section>
      <Section title="অভিজ্ঞতা ও মজুরি" onEdit={() => onEdit(1)}>
        <Row label="অভিজ্ঞতা" value={years.success ? `${toBanglaDigits(years.data)} বছর` : '—'} />
        <Row
          label="দৈনিক মজুরি"
          value={
            rate.success && rate.data !== null ? `${formatTaka(rate.data)}/দিন` : 'আলোচনা সাপেক্ষে'
          }
        />
        {values.contractNote ? <Row label="চুক্তিতে কাজ" value={values.contractNote} /> : null}
        {values.training ? <Row label="প্রশিক্ষণ" value={values.training} /> : null}
        {values.bio ? <Row label="নিজের সম্পর্কে" value={values.bio} /> : null}
      </Section>
      {engineer ? (
        <Section title="ইঞ্জিনিয়ারিং যোগ্যতা" onEdit={() => onEdit(1)}>
          <Row
            label="ডিগ্রি"
            value={`${engineer.degree ?? ''}, ${engineer.institution ?? ''} (${toBanglaDigits(engineer.passingYear ?? '')})`}
          />
          {engineer.membershipNo ? <Row label="সদস্য নম্বর" value={engineer.membershipNo} /> : null}
          <Row
            label="পরামর্শ ফি"
            value={fee.success && fee.data !== null ? formatTaka(fee.data) : 'আলোচনা সাপেক্ষে'}
          />
          {engineer.certificate?.uri ? (
            <Image
              source={{ uri: engineer.certificate.uri }}
              style={styles.photo}
              contentFit="cover"
              accessibilityLabel="ডিগ্রির সার্টিফিকেট"
            />
          ) : null}
        </Section>
      ) : null}
      <Section title="পরিচয় যাচাই" onEdit={() => onEdit(2)}>
        <Row
          label="NID নম্বর"
          value={nid.success ? `শেষে …${toBanglaDigits(nid.data.slice(-4))}` : '—'}
        />
        <View style={styles.photos}>
          {[values.nidFront, values.nidBack, values.avatar].map((photo, i) =>
            photo?.uri ? (
              <Image
                key={i}
                source={{ uri: photo.uri }}
                style={styles.photo}
                contentFit="cover"
                accessibilityLabel={['NID-এর সামনের ছবি', 'NID-এর পেছনের ছবি', 'আপনার ছবি'][i]}
              />
            ) : null,
          )}
        </View>
      </Section>
      <Text variant="caption" color="textMuted">
        জমা দেওয়ার পর অ্যাডমিন আপনার NID আর তথ্য যাচাই করবেন, দরকার হলে ফোন করবেন। অনুমোদন পেলে আপনার
        মিস্ত্রী আইডি দেওয়া হবে আর গ্রাহকরা আপনাকে খুঁজে পাবেন।
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  sectionHead: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  row: { gap: 2 },
  photos: { flexDirection: 'row', gap: spacing.sm },
  photo: {
    width: 88,
    height: 64,
    borderRadius: radius.sm,
    backgroundColor: colors.muted,
  },
});
