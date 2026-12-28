import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { api } from '@convex/_generated/api';
import { daysBetween, nextOccurrence } from '@convex/rules';
import { useQuery } from 'convex/react';

import { Icon } from '@/components/Icon';
import { localDate } from '@/lib/calendar';
import { useNow } from '@/lib/now';

type IconName = React.ComponentProps<typeof Icon>['name'];
const ICON: Record<string, IconName> = { met: 'heart', first_date: 'spark', together_since: 'couple', custom: 'gift', goal: 'flag' };
const pretty = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const inDays = (n: number) => (n === 0 ? 'Today' : n === 1 ? '1 day' : `${n} days`);

type Item = { key: string; kind: string; title: string; date: string; next: ReturnType<typeof nextOccurrence>; edit?: string };

function Row({ r }: { r: Item }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${r.title}, ${pretty(r.next?.date ?? r.date)}${r.next ? `, ${inDays(r.next.days)}` : ''}`}
      onPress={() => (r.edit ? router.push({ pathname: '/milestone/edit', params: { id: r.edit } }) : router.push({ pathname: '/goal/[id]', params: { id: r.key } }))}
      className="min-h-14 flex-row items-center gap-3 px-4 active:opacity-60"
    >
      <View className="size-9 items-center justify-center rounded-xl bg-soft"><Icon name={ICON[r.kind] ?? 'gift'} size={18} color="muted" /></View>
      <View className="flex-1 py-2">
        <Text numberOfLines={1} className="font-semibold text-ink">{r.title}</Text>
        <Text className="text-xs text-muted">{pretty(r.next?.date ?? r.date)}</Text>
      </View>
      {r.next && <Text className="font-semibold text-muted">{inDays(r.next.days)}</Text>}
    </Pressable>
  );
}

function Group({ items }: { items: Item[] }) {
  return (
    <View className="overflow-hidden rounded-[22px] border border-line bg-surf">
      {items.map((r, i) => <View key={r.key} className={i ? 'border-t border-line' : ''}><Row r={r} /></View>)}
    </View>
  );
}

export default function Milestones() {
  const data = useQuery(api.milestones.list);
  const today = localDate(useNow(60_000));
  if (data === undefined) return null;
  if (data === null) return <Text className="p-5 text-muted">Pair first.</Text>;

  const since = data.milestones.find((m) => m.kind === 'together_since');
  const rows: Item[] = [
    ...data.milestones.map((m) => ({ key: m._id, kind: m.kind as string, title: m.title, date: m.date, next: nextOccurrence(m.date, m.yearly, today), edit: m._id })),
    ...data.goals.map((x) => ({ key: x.noteId, kind: 'goal', title: x.title, date: x.date, next: nextOccurrence(x.date, false, today), })),
  ];
  const coming = rows.filter((r) => r.next).sort((a, b) => a.next!.days - b.next!.days);
  const past = rows.filter((r) => !r.next);

  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-4 p-5 pb-28" contentInsetAdjustmentBehavior="automatic">
      <View className="items-center rounded-[22px] bg-her/10 p-6">
        <Text className="text-[11px] font-bold uppercase tracking-widest text-her">Together</Text>
        {since ? (
          <>
            <Text accessibilityLabel={`${daysBetween(since.date, today)} days together`} className="mt-1.5 font-serif text-[54px] font-semibold leading-[60px] text-ink">{Math.max(0, daysBetween(since.date, today))}</Text>
            <Text className="text-muted">days since {pretty(since.date)}</Text>
          </>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/milestone/edit', params: { kind: 'together_since' } })} className="mt-2 min-h-11 justify-center">
            <Text className="font-semibold text-accent">Add the day you got together</Text>
          </Pressable>
        )}
      </View>
      {coming.length > 0 && <><Text accessibilityRole="header" className="text-[11px] font-bold uppercase tracking-widest text-muted">Coming up</Text><Group items={coming} /></>}
      {past.length > 0 && <><Text accessibilityRole="header" className="text-[11px] font-bold uppercase tracking-widest text-muted">Past</Text><Group items={past} /></>}
      {!rows.length && <Text className="text-center text-muted">Add dates you want to count up from or down to. Birthdays and anniversaries repeat every year.</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel="Add a milestone" onPress={() => router.push('/milestone/edit')} className="absolute bottom-5 right-5 size-[58px] items-center justify-center rounded-[20px] bg-ink active:scale-95">
        <Icon name="plus" size={28} color="bg" />
      </Pressable>
    </ScrollView>
  );
}
