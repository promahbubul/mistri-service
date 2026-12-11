import { BadgeCheck, Search } from 'lucide-react-native';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme';

/** Placeholder: skills and worker search arrive with Phase D. */
export default function CustomerHomeScreen() {
  return (
    <Screen title="মিস্ত্রী ২৪/৭">
      <Card>
        <Badge
          label="যাচাই করা মিস্ত্রী"
          tone="success"
          icon={<BadgeCheck size={14} color={colors.primary} />}
        />
        <Text variant="heading">দরকারি কাজের জন্য বিশ্বস্ত মিস্ত্রী</Text>
        <Text color="textMuted">
          ইলেকট্রিশিয়ান, প্লাম্বার, রাজমিস্ত্রী, রং মিস্ত্রী আরও অনেক। ফুলবাড়িয়ায় NID দিয়ে যাচাই করা।
        </Text>
        <Button
          title="মিস্ত্রী খুঁজুন"
          variant="action"
          icon={<Search size={18} color={colors.actionForeground} />}
        />
      </Card>
    </Screen>
  );
}
