import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';

import { OfflinePill } from '@/components/OfflinePill';
import { colorHex, dayLabel, dayOf, localDate, monthCells, shiftDate, whenLabel } from '@/lib/calendar';
import { useNow } from '@/lib/now';
import { Icon } from '@/components/Icon';

type Ev = NonNullable<ReturnType<typeof useQuery<typeof api.calendar.range>>>[number];

function Row({ e }: { e: Ev }) {
  const own = useQuery(api.users.me)?.couple?.calendarColor;
  const when = whenLabel(e);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${e.title}, ${when}${e.location ? `, ${e.location}` : ''}`}
      onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.googleEventId } })}
      className="min-h-14 flex-row items-stretch gap-3 py-3 active:opacity-60"
    >
      <View className="w-[5px] rounded-sm" style={{ backgroundColor: colorHex(e.colorId, own) }} />
      <View className="flex-1 justify-center">
        <Text numberOfLines={1} className="font-semibold text-ink">{e.title}</Text>
        {!!e.location && <Text numberOfLines={1} className="text-xs text-muted">{e.location}</Text>}
      </View>
      <Text className="self-center text-right text-xs text-muted">{when}</Text>
    </Pressable>
  );
}

function Groups({ events, today }: { events: Ev[]; today: string }) {
  const days = [...new Set(events.map(dayOf))].sort();
  return days.map((d) => (
    <View key={d}>
      <Text accessibilityRole="header" className="pb-1 pt-4 text-[11px] font-bold uppercase tracking-widest text-muted">{dayLabel(d, today)}</Text>
      {events.filter((e) => dayOf(e) === d).map((e) => <Row key={e.googleEventId} e={e} />)}
    </View>
  ));
}

function Empty({ connected }: { connected: boolean }) {
  return (
    <View className="items-center gap-2 pt-16">
      <Icon name="cal" size={40} color="muted" />
      <Text className="font-serif text-2xl font-semibold text-ink">{connected ? 'Nothing planned' : 'Plan together'}</Text>
      <Text className="max-w-[260px] text-center text-muted">
        {connected ? 'Tap + to add the first event.' : 'Connect Google Calendar to see and add events on one shared calendar.'}
      </Text>
      {!connected && (
        <Pressable accessibilityRole="button" onPress={() => router.push('/calendar-pick')} className="mt-3 min-h-12 items-center justify-center rounded-2xl bg-ink px-6 active:scale-[0.98]">
          <Text className="font-bold text-bg">Connect Google</Text>
        </Pressable>
      )}
    </View>
  );
}

export default function Calendar() {
  const { top } = useSafeAreaInsets();
  const now = useNow(60_000);
  const today = localDate(now);
  const me = useQuery(api.users.me);
  const connected = !!me?.couple?.calendarId;
  const [mode, setMode] = useState<'Agenda' | 'Month'>('Agenda');
  const [cursor, setCursor] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [picked, setPicked] = useState<string>();

  const from = mode === 'Agenda' ? today : `${cursor.y}-${String(cursor.m + 1).padStart(2, '0')}-01`;
  const to = mode === 'Agenda' ? shiftDate(today, 90) : localDate(new Date(cursor.y, cursor.m + 1, 1).getTime());
  const events = useQuery(api.calendar.range, connected ? { from, to } : 'skip');
  const cells = monthCells(cursor.y, cursor.m);
  const day = picked ?? today;
  const step = (n: number) => { setPicked(undefined); setCursor((c) => { const d = new Date(c.y, c.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; }); };
  // ponytail: a multi-day event is listed and dotted on its start day only.

  return (
    <View className="flex-1 bg-bg">
      <ScrollView contentContainerClassName="px-5 pb-28" contentContainerStyle={{ paddingTop: top + 8 }}>
        <View className="flex-row items-center justify-between pb-2">
          <Text accessibilityRole="header" className="font-serif text-3xl font-semibold text-ink">Calendar</Text>
          <View className="flex-row items-center">
            <Pressable accessibilityRole="button" accessibilityLabel="Milestones" onPress={() => router.push('/milestones')} hitSlop={4} className="mr-2 size-11 items-center justify-center rounded-full active:scale-95">
              <Icon name="heart" size={22} color="ink" />
            </Pressable>
            {connected && (
              <View className="w-[150px] flex-row rounded-xl bg-soft p-[3px]" accessibilityRole="radiogroup">
                {(['Agenda', 'Month'] as const).map((m) => (
                  <Pressable key={m} accessibilityRole="radio" accessibilityState={{ selected: m === mode }} onPress={() => setMode(m)} className={`min-h-11 flex-1 items-center justify-center rounded-[9px] ${m === mode ? 'bg-surf' : ''}`}>
                    <Text className={`text-[13.5px] ${m === mode ? 'font-semibold text-ink' : 'font-semibold text-muted'}`}>{m}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        </View>
        <OfflinePill />
        {!connected ? (
          me ? <Empty connected={false} /> : null
        ) : mode === 'Agenda' ? (
          events === undefined ? null : events.length === 0 ? <Empty connected /> : <Groups events={events} today={today} />
        ) : (
          <>
            <View className="flex-row items-center justify-between">
              <Text accessibilityRole="header" className="text-[17px] font-bold text-ink">{new Date(cursor.y, cursor.m, 1).toLocaleDateString('en-IE', { month: 'long', year: 'numeric' })}</Text>
              <View className="flex-row gap-2">
                {([[-1, 'Previous month', 'chevl'], [1, 'Next month', 'chev']] as const).map(([n, l, icon]) => (
                  <Pressable key={l} accessibilityRole="button" accessibilityLabel={l} onPress={() => step(n)} hitSlop={4} className="size-9 items-center justify-center rounded-full border border-line bg-surf active:scale-95">
                    <Icon name={icon} size={18} color="muted" />
                  </Pressable>
                ))}
              </View>
            </View>
            <View className="flex-row flex-wrap gap-y-[3px]">
              {[...'MTWTFSS'].map((d, i) => <Text key={i} className="w-[14.28%] py-1.5 text-center text-[13px] text-muted">{d}</Text>)}
              {cells.map((d, i) => {
                const evs = d ? (events ?? []).filter((e) => dayOf(e) === d) : [];
                const sel = d === day;
                return (
                  <View key={i} className="h-[46px] w-[14.28%] items-center">
                    {d && (
                      <Pressable accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={`${dayLabel(d, today)}${evs.length ? `, ${evs.length} events` : ''}`} onPress={() => setPicked(d)} className="items-center">
                        <View className={`size-[34px] items-center justify-center rounded-full ${d === today ? 'bg-ink' : sel ? 'border-2 border-ink' : ''}`}>
                          <Text className={`${d === today ? 'font-bold text-bg' : 'font-medium text-ink'}`}>{Number(d.slice(8))}</Text>
                        </View>
                        <View className="mt-px h-[5px] flex-row gap-1">
                          {evs.slice(0, 3).map((e) => <View key={e.googleEventId} className="size-[5px] rounded-full" style={{ backgroundColor: colorHex(e.colorId, me?.couple?.calendarColor) }} />)}
                        </View>
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>
            <View className="my-1.5 h-px bg-line" />
            <Text accessibilityRole="header" className="text-[11px] font-bold uppercase tracking-widest text-muted">{dayLabel(day, today)}</Text>
            {(events ?? []).filter((e) => dayOf(e) === day).map((e) => <Row key={e.googleEventId} e={e} />)}
            {events && !events.some((e) => dayOf(e) === day) && <Text className="text-muted">Nothing on this day.</Text>}
          </>
        )}
      </ScrollView>
      {connected && (
        <Pressable accessibilityRole="button" accessibilityLabel="New event" onPress={() => router.push('/event/new')} className="absolute bottom-5 right-5 size-[58px] items-center justify-center rounded-[20px] bg-ink active:scale-95">
          <Icon name="plus" size={28} color="bg" />
        </Pressable>
      )}
    </View>
  );
}
