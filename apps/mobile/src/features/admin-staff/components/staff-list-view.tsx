import { ROLE_LABELS, USER_STATUS_LABELS, formatPhoneLocal } from '@/contracts';
import { router } from 'expo-router';
import { ShieldCheck, UserPlus } from 'lucide-react-native';

import { DetailScreen } from '@/components/detail-screen';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ListItem } from '@/components/ui/list-item';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

import { useStaff } from '../hooks';

/** The admin's "স্টাফ": who runs the office, with their role. The list is short, so it is whole. */
export function StaffListView() {
  const staff = useStaff();
  const { user } = useSession();
  return (
    <DetailScreen back="/admin-more" title="স্টাফ" query={staff} missing="তালিকা পাওয়া যায়নি।">
      {(members) => (
        <>
          <Button
            title="নতুন স্টাফ"
            fullWidth
            icon={<UserPlus size={18} color={colors.primaryForeground} />}
            onPress={() => router.push('/admin-staff/new')}
          />
          {members.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="এখনো কোনো স্টাফ নেই"
              description="নতুন স্টাফ যোগ করলে এখানে দেখা যাবে।"
            />
          ) : (
            <Card>
              {members.map((member) => (
                <ListItem
                  key={member.id}
                  title={`${member.name ?? 'নাম দেওয়া নেই'}${member.id === user?.id ? ' (আপনি)' : ''}`}
                  subtitle={`${formatPhoneLocal(member.phone)} · ${USER_STATUS_LABELS[member.status]}`}
                  trailing={
                    <Badge
                      label={ROLE_LABELS[member.role]}
                      tone={member.status === 'BLOCKED' ? 'danger' : 'success'}
                    />
                  }
                  onPress={() =>
                    router.push({ pathname: '/admin-staff/[id]', params: { id: member.id } })
                  }
                />
              ))}
            </Card>
          )}
        </>
      )}
    </DetailScreen>
  );
}
