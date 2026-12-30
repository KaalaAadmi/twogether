import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { api } from '@convex/_generated/api';
import { useAction, useQuery } from 'convex/react';

import { colorHex, colorName, timeOf } from '@/lib/calendar';
import { msg } from '@/lib/error';

const day = (ms: number) => new Date(ms).toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' });

export default function EventDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const e = useQuery(api.calendar.event, { googleEventId: id });
  const remove = useAction(api.calendar.remove);
  const couple = useQuery(api.users.me)?.couple;
  const cal = couple?.calendarName, own = couple?.calendarColor;
  const [busy, setBusy] = useState(false);
  if (e === undefined) return null;
  if (e === null) return <Text className="p-5 text-muted">This event no longer exists.</Text>;

  const s = Date.parse(e.allDay ? `${e.start}T12:00:00` : e.start), en = Date.parse(e.allDay ? `${e.end}T12:00:00` : e.end) - (e.allDay ? 86_400_000 : 0);
  const when = e.allDay ? (e.start === e.end || en <= s ? `${day(s)} · All day` : `${day(s)} to ${day(en)} · All day`) : `${day(s)} · ${timeOf(s)} to ${timeOf(en)}`;
  const del = () =>
    Alert.alert(`Delete "${e.title}"?`, 'It disappears from the shared Google calendar for both of you.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { setBusy(true); try { await remove({ googleEventId: e.googleEventId }); router.back(); } catch (x) { setBusy(false); Alert.alert("Couldn't delete", msg(x)); } } },
    ]);

  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-4 p-5 pb-10" contentInsetAdjustmentBehavior="automatic">
      <View className="flex-row gap-3">
        <View className="w-1.5 rounded-full" style={{ backgroundColor: colorHex(e.colorId, own) }} />
        <View className="flex-1">
          <Text accessibilityRole="header" className="font-serif text-2xl font-semibold text-ink">{e.title}</Text>
          <Text className="mt-1 text-muted">{when}</Text>
        </View>
      </View>
      <View className="overflow-hidden rounded-[22px] border border-line bg-surf">
        {([
          e.location && ['Location', e.location],
          ['Calendar', `${cal ?? 'Shared calendar'} · ${colorName(e.colorId, own)}`],
          e.createdByName && ['Created by', e.mine ? 'You' : e.createdByName],
        ] as const).filter(Boolean).map((r, i) => r && (
          <View key={r[0]} className={`min-h-12 justify-center px-4 py-2 ${i ? 'border-t border-line' : ''}`}>
            <Text className="text-xs text-muted">{r[0]}</Text>
            <Text className="text-ink">{r[1]}</Text>
          </View>
        ))}
      </View>
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/event/new', params: { edit: e.googleEventId } })} className="min-h-12 items-center justify-center rounded-2xl bg-ink active:scale-[0.98]"><Text className="font-bold text-bg">Edit</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={del} className="min-h-12 items-center justify-center rounded-2xl border border-line bg-surf active:scale-[0.98]"><Text className="font-bold text-alert">Delete event</Text></Pressable>
    </ScrollView>
  );
}
