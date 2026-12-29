import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation, useQuery } from 'convex/react';
import { router, useLocalSearchParams } from 'expo-router';
import KV from 'expo-sqlite/kv-store';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { StoryPlayer } from '@/components/StoryPlayer';
import { Button } from '@/components/ui';
import { msg } from '@/lib/error';
import { ThemeVars } from '@/lib/theme';

type Story = NonNullable<ReturnType<typeof useQuery<typeof api.stories.get>>>;

const SIZES = [15, 17, 19, 22, 25]; // story text, saved per phone
const SIZE_KEY = 'story-font';
const NIGHT_INK = '#D9D0D6'; // dimmer than the dark theme's ink, for reading in bed

const storedSize = () => {
  try {
    const n = Number(KV.getItemSync(SIZE_KEY));
    return SIZES.includes(n) ? n : SIZES[1];
  } catch {
    return SIZES[1];
  }
};

export default function StoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useQuery(api.stories.get, { id });
  const remove = useMutation(api.stories.remove);
  const { top } = useSafeAreaInsets();
  const [size, setSize] = useState(storedSize);
  const step = (by: number) => {
    const next = SIZES[SIZES.indexOf(size) + by];
    if (!next) return;
    setSize(next);
    KV.setItem(SIZE_KEY, String(next)).catch(() => {});
  };
  const del = () =>
    Alert.alert('Delete this story?', 'It’s removed for both of you, recordings too.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove({ id: id as Id<'stories'> }).then(() => router.back()).catch((e) => Alert.alert("Couldn't delete", msg(e))) },
    ]);
  const font = (by: number, label: string, text: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !SIZES[SIZES.indexOf(size) + by] }} onPress={() => step(by)}
      className="h-11 min-w-12 items-center justify-center rounded-full bg-soft active:opacity-60" style={{ opacity: SIZES[SIZES.indexOf(size) + by] ? 1 : 0.35 }}>
      <Text className="text-[15px] font-semibold text-ink">{text}</Text>
    </Pressable>
  );
  return (
    <ThemeVars dark>
      <StatusBar style="light" />
      <View className="flex-1 bg-bg" style={{ paddingTop: top }}>
        <View className="flex-row items-center justify-between px-4 pt-2">
          {s?.deletable ? <Pressable accessibilityRole="button" accessibilityLabel="Delete story" onPress={del} className="size-11 items-center justify-center rounded-full active:opacity-60"><Icon name="trash" size={20} color="muted" /></Pressable> : <View className="size-11" />}
          <View className="flex-row gap-2">{font(-1, 'Smaller text', 'A−')}{font(1, 'Bigger text', 'A+')}</View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} className="size-11 items-center justify-center rounded-full bg-soft active:opacity-60"><Icon name="x" size={20} color="ink" /></Pressable>
        </View>
        {s === undefined ? null : s ? <Reader key={s._id} s={s} size={size} /> : <Text className="p-6 text-muted">This story no longer exists.</Text>}
      </View>
    </ThemeVars>
  );
}

function Reader({ s, size }: { s: Story; size: number }) {
  const markRead = useMutation(api.stories.markRead);
  const [read, setRead] = useState(false);
  const [picked, setPicked] = useState<string>();
  const { bottom } = useSafeAreaInsets();
  const rec = s.recordings.find((r) => r._id === picked) ?? s.recordings[0];
  const mark = () => markRead({ id: s._id }).then(() => setRead(true)).catch((e) => Alert.alert("Couldn't mark it read", msg(e)));
  return (
    <>
      <ScrollView contentContainerClassName="w-full max-w-[560px] self-center px-6 pb-10 pt-4">
        <Text accessibilityRole="header" className="mb-5 font-serif text-[28px] font-semibold leading-[34px] text-ink">{s.title}</Text>
        {s.text?.split(/\n+/).map((p, i) => <Text key={i} className="mb-4 font-serif" style={{ color: NIGHT_INK, fontSize: size, lineHeight: Math.round(size * 1.65) }}>{p}</Text>)}
        <View className="mt-4 gap-2">
          <Button label={read ? 'Marked as read' : 'Mark as read'} disabled={read} onPress={mark} />
          {s.kind !== 'recorded' && <Button kind="soft" label="Record this story" icon={<Icon name="mic" size={18} color="ink" />} onPress={() => router.push({ pathname: '/story/record', params: { id: s._id } })} />}
        </View>
      </ScrollView>
      {rec && (
        <View className="gap-2 px-4 pt-2" style={{ paddingBottom: bottom + 8 }}>
          {s.recordings.length > 1 && (
            <View className="flex-row gap-2">
              {s.recordings.map((r) => (
                <Pressable key={r._id} accessibilityRole="button" accessibilityState={{ selected: r._id === rec._id }} onPress={() => setPicked(r._id)} className={`h-11 justify-center rounded-full px-4 ${r._id === rec._id ? 'bg-btn' : 'bg-soft'}`}>
                  <Text className={`text-[13px] font-semibold ${r._id === rec._id ? 'text-btnt' : 'text-ink'}`}>{r.by === 'you' ? 'Yours' : r.by}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <StoryPlayer key={rec._id} url={rec.url} title={s.title} seconds={rec.durationMs / 1000} label={`Recorded by ${rec.by} · ${Math.max(1, Math.round(rec.durationMs / 60_000))} min`} />
        </View>
      )}
    </>
  );
}
