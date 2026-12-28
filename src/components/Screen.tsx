import { Link } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ponytail: placeholder body until each tab is built from design/ mockups
export function Screen({ title, note, settings }: { title: string; note: string; settings?: boolean }) {
  const { top } = useSafeAreaInsets();
  return (
    <View className="flex-1 gap-4 bg-bg px-5" style={{ paddingTop: top + 16 }}>
      <View className="flex-row items-center justify-between">
        <Text accessibilityRole="header" className="font-serif text-3xl font-semibold text-ink">{title}</Text>
        {settings && (
          <Link href="/settings" asChild>
            <Pressable accessibilityRole="button" accessibilityLabel="Settings" className="min-h-11 justify-center" hitSlop={8}>
              <Text className="text-base font-semibold text-accent">Settings</Text>
            </Pressable>
          </Link>
        )}
      </View>
      <View className="rounded-[22px] border border-line bg-surf p-5">
        <Text className="text-muted">{note}</Text>
      </View>
    </View>
  );
}
