import { Tabs } from 'expo-router/js-tabs';
import { BriefcaseBusiness, LayoutDashboard, UserRound } from 'lucide-react-native';

import { useTabBarScreenOptions } from '@/components/tab-bar-options';

/** Tab names differ from the customer's so the two groups never share a URL. */
export default function WorkerTabs() {
  const screenOptions = useTabBarScreenOptions();
  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'ড্যাশবোর্ড',
          tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="jobs"
        options={{
          title: 'আমার কাজ',
          tabBarIcon: ({ color, size }) => <BriefcaseBusiness color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="worker-profile"
        options={{
          title: 'প্রোফাইল',
          tabBarIcon: ({ color, size }) => <UserRound color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
