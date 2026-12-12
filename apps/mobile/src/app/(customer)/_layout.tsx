import { Tabs } from 'expo-router/js-tabs';
import { ClipboardList, House, UserRound } from 'lucide-react-native';

import { useTabBarScreenOptions } from '@/components/tab-bar-options';

export default function CustomerTabs() {
  const screenOptions = useTabBarScreenOptions();
  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="home"
        options={{
          title: 'হোম',
          tabBarIcon: ({ color, size }) => <House color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: 'আমার বুকিং',
          tabBarIcon: ({ color, size }) => <ClipboardList color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'প্রোফাইল',
          tabBarIcon: ({ color, size }) => <UserRound color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
