import { Tabs } from 'expo-router';
import { View } from 'react-native';

import { useTheme } from '@/lib/theme';
import { Icon } from '@/components/Icon';

const tabs = [
  { name: 'index', title: 'Home', icon: 'heart' },
  { name: 'map', title: 'Map', icon: 'map' },
  { name: 'moments', title: 'Moments', icon: 'img' },
  { name: 'lists', title: 'Lists', icon: 'list' },
  { name: 'calendar', title: 'Calendar', icon: 'cal' },
] as const;

// Mockup .tabbar: 88 px, hairline top, ink when active with a 56x30 soft pill behind the icon, 10.5 px labels.
export default function TabsLayout() {
  const t = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.ink,
        tabBarInactiveTintColor: t.muted,
        tabBarLabelStyle: { fontSize: 10.5, fontWeight: '600', marginTop: 2 },
        tabBarStyle: { backgroundColor: t.bg, borderTopColor: t.line, height: 88, paddingTop: 8 },
      }}
    >
      {tabs.map((x) => (
        <Tabs.Screen
          key={x.name}
          name={x.name}
          options={{
            title: x.title,
            tabBarIcon: ({ focused }) => (
              <View className={`h-[30px] w-14 items-center justify-center rounded-[15px] ${focused ? 'bg-soft' : ''}`}>
                <Icon name={x.icon} color={focused ? t.ink : t.muted} size={22} width={focused ? 2.3 : 1.9} />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
