import { Redirect, Tabs } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLock } from '@/lib/lock';
import { palette, ThemeVars } from '@/lib/theme';
import { Icon } from '@/components/Icon';

const p = palette.naughty;
const tabs = [
  { name: 'index', title: 'Pink', icon: 'drop' },
  { name: 'notes', title: 'Notes', icon: 'text' },
  { name: 'dares', title: 'Dares', icon: 'flame' },
  { name: 'map', title: 'Map', icon: 'globe' },
  { name: 'library', title: 'Library', icon: 'stack' },
  { name: 'tips', title: 'Tips', icon: 'spark' },
] as const;

// Separate palette and a hard gate: `inside` is only set by a fresh biometric check and is cleared whenever the app leaves the foreground.
export default function NaughtyLayout() {
  const inside = useLock((s) => s.inside);
  const { top } = useSafeAreaInsets();
  if (!inside) return <Redirect href="/" />;
  return (
    <ThemeVars naughty>
      <View className="flex-1 bg-bg" style={{ paddingTop: top }}>
        <View className="flex-row items-center justify-between px-5 py-2">
          <View className="flex-row items-center gap-1 rounded-full bg-soft px-3 py-1">
            <Icon name="lock" size={11} color={p.accent} />
            <Text className="text-xs font-bold text-accent">Inside</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Exit naughty mode" hitSlop={12} onPress={() => useLock.setState({ inside: false })} className="min-h-11 justify-center">
            <Text className="font-bold text-accent">Exit</Text>
          </Pressable>
        </View>
        <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: p.bg }, tabBarActiveTintColor: p.accent, tabBarInactiveTintColor: p.muted, tabBarStyle: { backgroundColor: p.bg, borderTopColor: p.line } }}>
          {tabs.map((x) => (
            <Tabs.Screen key={x.name} name={x.name} options={{ title: x.title, tabBarIcon: ({ focused, size }) => <Icon name={x.icon} color={focused ? p.accent : p.muted} size={size} /> }} />
          ))}
        </Tabs>
      </View>
    </ThemeVars>
  );
}
