import { Tabs } from 'expo-router/js-tabs';
import { ClipboardList, HardHat, LayoutDashboard, Menu } from 'lucide-react-native';

import { useTabBarScreenOptions } from '@/components/tab-bar-options';

/** Tab names start with "admin" so they never share a URL with the customer's or worker's. */
export default function AdminTabs() {
  const screenOptions = useTabBarScreenOptions();
  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="admin"
        options={{
          title: 'ড্যাশবোর্ড',
          tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="admin-bookings"
        options={{
          title: 'বুকিং',
          tabBarIcon: ({ color, size }) => <ClipboardList color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="admin-workers"
        options={{
          title: 'মিস্ত্রী',
          tabBarIcon: ({ color, size }) => <HardHat color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="admin-more"
        options={{
          title: 'আরও',
          tabBarIcon: ({ color, size }) => <Menu color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
