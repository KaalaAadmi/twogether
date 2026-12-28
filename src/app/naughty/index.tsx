import { api } from '@convex/_generated/api';
import { heatGrid, pinkShade } from '@convex/rules';
import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { Line, Pill } from '@/components/Pickers';
import { localDate } from '@/lib/calendar';
import { msg } from '@/lib/error';

// Five shades for 0/1/2/3/4+. Fixed hex: this screen only ever shows on the naughty palette.
const SHADE = ['#2A1521', '#5A1F3D', '#8E2B5E', '#C93A83', '#FF4F93'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function Pink() {
  const data = useQuery(api.naughty.pink);
  const setDay = useMutation(api.naughty.setDay);
  const [sheet, setSheet] = useState(false);
  const [when, setWhen] = useState(() => Date.now() - 86_400_000);
  const [count, setCount] = useState(1);
  if (!data) return null;

  const grid = heatGrid(data.today);
  const today = data.days[data.today] ?? 0;
  const save = async (date: string, n: number) => {
    try { await setDay({ date, count: n }); return true; } catch (e) { Alert.alert("Couldn't save", msg(e)); return false; }
  };

  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-3 p-5" contentInsetAdjustmentBehavior="automatic">
      <View className="gap-3 rounded-[22px] border border-line bg-surf p-4">
        <View className="flex-row items-center justify-between">
          <View>
            <Text className="font-bold text-ink">Pink graph</Text>
            <Text className="text-xs text-muted">Shared · live on both phones</Text>
          </View>
          <View className="items-center">
            <Text className="font-serif text-4xl font-semibold text-accent">{data.year}</Text>
            <Text className="text-xs text-muted">this year</Text>
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentOffset={{ x: 9999, y: 0 }} accessible accessibilityLabel={`${data.year} this year`}>
          <View className="flex-row gap-[3px]">
            {grid.map((week, w) => (
              <View key={w} className="gap-[3px]">
                {week.map((d, i) => (
                  <View key={i} style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: d ? SHADE[pinkShade(data.days[d] ?? 0)] : 'transparent' }} />
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
        <Text className="text-xs text-muted">{MONTHS[Number(grid[0][0]!.slice(5, 7)) - 1]} to {MONTHS[Number(data.today.slice(5, 7)) - 1]}</Text>
      </View>
      <View className="flex-row items-center justify-between rounded-[22px] border border-line bg-surf p-4">
        <View>
          <Text className="text-xs font-bold uppercase text-muted">Today</Text>
          <Text className="font-serif text-3xl font-semibold text-ink">{today}</Text>
        </View>
        <View className="flex-row gap-2">
          <Pressable accessibilityRole="button" accessibilityLabel="Add one today" onPress={() => save(data.today, today + 1)} className="min-h-11 min-w-16 items-center justify-center rounded-full bg-accent px-5 active:scale-95"><Text className="font-bold text-white">+1</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => setSheet(true)} className="min-h-11 items-center justify-center rounded-full bg-soft px-4 active:scale-95"><Text className="font-bold text-ink">Earlier day</Text></Pressable>
        </View>
      </View>
      {today > 0 && <Pressable accessibilityRole="button" onPress={() => save(data.today, today - 1)} className="min-h-11 items-center justify-center"><Text className="text-muted">Take one off today</Text></Pressable>}
      <Text className="px-2 text-center text-xs text-muted">Never appears in widgets, notifications or Google Calendar.</Text>

      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
        <Pressable accessibilityLabel="Close" className="flex-1 bg-black/50" onPress={() => setSheet(false)} />
        <View className="gap-4 rounded-t-[28px] bg-surf p-5 pb-10">
          <Text className="text-lg font-bold text-ink">Log on a day</Text>
          <View className="overflow-hidden rounded-2xl border border-line">
            <Line label="Day"><Pill label="Day" mode="date" value={when} onChange={(ms) => setWhen(Math.min(ms, Date.now()))} text={new Date(when).toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' })} /></Line>
          </View>
          <View className="flex-row items-center justify-center gap-6">
            <Pressable accessibilityRole="button" accessibilityLabel="Fewer" onPress={() => setCount((n) => Math.max(0, n - 1))} className="size-12 items-center justify-center rounded-full bg-soft"><Text className="text-2xl text-ink">−</Text></Pressable>
            <Text accessibilityLiveRegion="polite" className="font-serif text-4xl font-semibold text-accent">{count}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="More" onPress={() => setCount((n) => Math.min(20, n + 1))} className="size-12 items-center justify-center rounded-full bg-soft"><Text className="text-2xl text-ink">+</Text></Pressable>
          </View>
          <Text className="text-center text-xs text-muted">Sets that day’s total. 0 removes the day.</Text>
          <Pressable accessibilityRole="button" onPress={async () => { if (await save(localDate(when), count)) setSheet(false); }} className="min-h-12 items-center justify-center rounded-2xl bg-accent"><Text className="font-bold text-white">Save</Text></Pressable>
        </View>
      </Modal>
    </ScrollView>
  );
}
