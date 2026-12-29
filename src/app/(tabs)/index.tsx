import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';

import { addDays, daysBetween, MOODS, nextOccurrence } from '@convex/rules';

import { Avatar, Banner, Button, Cap, Card, Fresh, Logo, MiniMap } from '@/components/ui';
import { useAskUpdate } from '@/components/AskUpdate';
import { VisitPrompt } from '@/components/VisitPrompt';
import { useToast } from '@/components/Toast';
import { colorHex, localDate } from '@/lib/calendar';
import { useCycleSync } from '@/lib/cycleSync';
import { ageLabel, distanceLabel, freshness, stayLabel } from '@/lib/freshness';
import { HEAT } from '@/lib/heat';
import { enterNaughty } from '@/lib/lock';
import { useNow } from '@/lib/now';
import { usePostWidgetSync } from '@/lib/postWidget';
import { Icon } from '@/components/Icon';

const COL = { outfit: '#E2546B', food: '#E3A21A', general: '#4A63D9' } as const;
const ICO = { outfit: 'shirt', food: 'food', general: 'star' } as const;

function PartnerCard({ name }: { name: string }) {
  const data = useQuery(api.locations.pair);
  const now = useNow();

  if (data === undefined) {
    return (
      <View accessibilityLabel="Loading partner" className="gap-4 rounded-[28px] border border-line bg-surf p-5">
        <View className="flex-row items-center gap-3">
          <View className="size-11 rounded-full bg-soft" />
          <View className="flex-1 gap-2"><View className="h-3.5 w-3/5 rounded-md bg-soft" /><View className="h-2.5 w-2/5 rounded-md bg-soft" /></View>
        </View>
        <View className="h-9 w-1/2 rounded-lg bg-soft" />
        <View className="h-24 rounded-2xl bg-soft" />
      </View>
    );
  }
  const p = data?.partner;
  if (!p) {
    return (
      <Card className="items-center gap-1 px-4 py-7">
        <Icon name="pin" size={30} color="muted" />
        <Text className="mt-2 font-bold text-ink">Waiting for {name}’s first location</Text>
        <Text className="text-center text-[13px] text-muted">It appears once their phone has reported. Ask them to open TwoGether once.</Text>
      </Card>
    );
  }
  const ageMs = Math.max(0, now - p.recordedAt);
  const f = freshness(ageMs);
  const stay = stayLabel(p.placeName, p.stillSince, now);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${ageLabel(ageMs)}. Open details`} onPress={() => router.push('/partner')} className="rounded-[28px] border border-line bg-surf p-5 active:opacity-90">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <Avatar who="her" size={44} letter={[...name][0]} />
          <View>
            <Text className="text-[17px] font-bold text-ink">{name}</Text>
            <Fresh f={f} text={ageLabel(ageMs)} />
          </View>
        </View>
        {p.battery !== undefined && (
          <View accessibilityLabel={`Battery ${p.battery}%${p.charging ? ', charging' : ''}`} className="flex-row items-center gap-1">
            <Icon name="batt" size={20} color="muted" />
            <Text className="font-bold text-ink">{p.battery}%</Text>
          </View>
        )}
      </View>
      <View className="mt-4 flex-row items-end gap-2">
        <Text className={`font-serif text-[40px] font-semibold leading-[44px] ${f === 'stale' ? 'text-stale' : 'text-ink'}`}>
          {data.distanceM === null ? '—' : `${f === 'stale' ? '≈ ' : ''}${distanceLabel(data.distanceM)}`}
        </Text>
        <Text className="pb-1.5 text-[13px] text-muted">{f === 'stale' ? 'last known' : 'away'}</Text>
        {!!data.mood && (
          <View className="ml-auto h-[30px] flex-row items-center gap-1.5 rounded-full border border-line bg-surf px-3">
            <Icon name="smile" size={15} color="ink" />
            <Text className="text-[13px] font-semibold text-ink">{data.mood}</Text>
          </View>
        )}
      </View>
      {!!stay && (
        <View className="mt-2 flex-row items-center gap-2">
          <Icon name="pin" size={16} color="muted" />
          <Text className="text-[13px] text-muted">{stay}</Text>
        </View>
      )}
      {f !== 'stale' && <View className="mt-4"><MiniMap her={p} me={data.me} /></View>}
    </Pressable>
  );
}

function StaleHelp({ name, lastAt }: { name: string; lastAt: number }) {
  const { ask, line, asking } = useAskUpdate(lastAt);
  const [toast, toastNode] = useToast(2600);
  return (
    <>
      <Banner kind="warn">{name}’s phone hasn’t checked in for a while.</Banner>
      {line && <Banner kind="info">{line}</Banner>}
      <Button
        kind="sec"
        label="Ask for a fresh location"
        icon={<Icon name="refresh" size={18} color="ink" />}
        disabled={asking}
        onPress={() => ask().then((m) => m && toast(m))}
      />
      {toastNode}
    </>
  );
}

function NudgeButton({ name }: { name: string }) {
  const send = useMutation(api.nudges.send);
  const [state, setState] = useState<'idle' | 'sent' | 'wait'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const press = async () => {
    if (state !== 'idle') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); // instant tap feel
    let next: 'sent' | 'wait' = 'wait';
    try {
      next = (await send()).sent ? 'sent' : 'wait';
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Couldn't send", 'Check your connection and try again.');
      return;
    }
    Haptics.notificationAsync(next === 'sent' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
    setState(next);
    timer.current = setTimeout(() => setState('idle'), 2000);
  };
  const sent = state === 'sent';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={sent ? 'Nudge sent' : state === 'wait' ? 'Nudge already sent a moment ago' : `Nudge ${name}`}
      onPress={press}
      className={`h-[58px] flex-row items-center justify-center gap-2.5 rounded-[20px] active:scale-[0.96] ${sent ? 'bg-fresh' : 'bg-her'}`}
    >
      <Icon name={sent ? 'check' : 'heart'} size={22} color="#fff" fill={sent ? 'none' : '#fff'} width={sent ? 3 : 1.9} />
      <Text className="text-[17px] font-bold text-white">
        {sent ? `Sent to ${name}` : state === 'wait' ? 'Easy there, just sent one' : `Nudge ${name}`}
      </Text>
    </Pressable>
  );
}

const MONTHS = (from: string, n: number) =>
  Array.from({ length: n / 7 }, (_, w) => {
    const m = new Date(`${addDays(from, w * 7)}T12:00:00`).toLocaleDateString('en-IE', { month: 'short' });
    const prev = w ? new Date(`${addDays(from, (w - 1) * 7)}T12:00:00`).toLocaleDateString('en-IE', { month: 'short' }) : '';
    return m === prev ? null : m;
  });

function MetCard() {
  const met = useQuery(api.met.summary);
  const cells = met?.cells ?? [];
  const months = met ? MONTHS(met.from, cells.length) : [];
  return (
    <Card onPress={() => router.push('/met')} label="Time together, open details" className="gap-2">
      <View className="flex-row items-center justify-between">
        <View>
          <Text className="font-bold text-ink">Time together</Text>
          <Text className="text-[13px] text-muted">Days met this year</Text>
        </View>
        <Text className="font-serif text-[30px] font-semibold text-ink">{met?.year ?? '–'}</Text>
      </View>
      <View className="h-4" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {months.map((m, w) => m && <Text key={w} numberOfLines={1} className="absolute text-[10.5px] text-muted" style={{ left: `${(w / months.length) * 100}%` }}>{m}</Text>)}
      </View>
      <View className="flex-row gap-[3px]" accessibilityLabel="Heatmap of days you met">
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <View key={w} className="flex-1 gap-[3px]">
            {cells.slice(w * 7, w * 7 + 7).map((n, i) => <View key={i} className={`aspect-square rounded-[3px] ${HEAT[n]}`} />)}
          </View>
        ))}
      </View>
      <View className="mt-1 flex-row items-center justify-between">
        <Text className="flex-1 text-[13px] text-muted">{met?.today ? 'You met today' : 'Today counts at 20+ min together'}</Text>
        <View className="flex-row items-center gap-[3px]">
          <Text className="mr-0.5 text-[11px] text-muted">Less</Text>
          {HEAT.map((h, i) => <View key={i} className={`size-[11px] rounded-[3px] ${h}`} />)}
          <Text className="ml-0.5 text-[11px] text-muted">More</Text>
        </View>
      </View>
    </Card>
  );
}

function when(start: string, allDay: boolean, now: number) {
  const t = allDay ? new Date(`${start}T00:00:00`).getTime() : new Date(start).getTime();
  const d = new Date(t);
  const day = new Date(now).toDateString() === d.toDateString() ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const text = allDay ? day : `${day}, ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })}`;
  const ms = Math.max(0, t - now);
  const h = Math.floor(ms / 3_600_000);
  const left = ms < 3_600_000 ? `${Math.max(1, Math.round(ms / 60_000))}m` : h < 48 ? `${h}h` : `${Math.floor(h / 24)}d`;
  return { text, left };
}

function EventCard() {
  const e = useQuery(api.calendar.next);
  const own = useQuery(api.users.me)?.couple?.calendarColor;
  const now = useNow(60_000);
  if (e === undefined) return null;
  if (e === null) {
    return (
      <Card className="flex-row items-center gap-3">
        <View className="size-11 items-center justify-center rounded-[14px] bg-soft"><Icon name="cal" size={22} color="muted" /></View>
        <Text className="flex-1 text-muted">Nothing planned yet. Events from your shared calendar show up here.</Text>
      </Card>
    );
  }
  const w = when(e.start, e.allDay, now);
  const c = colorHex(e.colorId, own);
  return (
    <Card onPress={() => router.push('/calendar')} label={`${e.title}, ${w.text}, ${w.left} to go`} className="flex-row items-center gap-3">
      <View className="size-11 items-center justify-center rounded-[14px]" style={{ backgroundColor: `${c}22` }}><Icon name="cake" size={22} color={c} /></View>
      <View className="flex-1">
        <Text className="font-bold text-ink">{e.title}</Text>
        <Text className="text-[13px] text-muted">{w.text}</Text>
      </View>
      <View className="items-center">
        <Text className="font-serif text-[26px] font-semibold text-ink">{w.left}</Text>
        <Text className="text-[13px] text-muted">to go</Text>
      </View>
    </Card>
  );
}

function MoodPicker({ mine }: { mine: string | undefined }) {
  const set = useMutation(api.users.setMood);
  const [toast, toastNode] = useToast(2600);
  const pick = (mood: string | null) => set({ mood }).catch(() => toast('Couldn’t save. Check your connection'));
  return (
    <Card className="gap-2">
      <Cap>Your mood</Cap>
      <View accessibilityRole="radiogroup" className="flex-row items-center justify-between">
        {MOODS.map((m) => (
          <Pressable key={m} accessibilityRole="radio" accessibilityLabel={`Mood ${m}`} accessibilityState={{ selected: mine === m }} onPress={() => pick(m)} className={`size-11 items-center justify-center rounded-full ${mine === m ? 'border-[1.5px] border-ink bg-soft' : ''}`}>
            <Text className="text-[22px]">{m}</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Clear mood" disabled={!mine} onPress={() => pick(null)} className={`size-11 items-center justify-center ${mine ? '' : 'opacity-30'}`}>
          <Icon name="x" size={18} color="muted" />
        </Pressable>
      </View>
      {toastNode}
    </Card>
  );
}

function TipCard() {
  const t = useQuery(api.tips.today);
  if (!t?.tip) return null;
  return (
    <Card onPress={() => router.push('/tip')} label={`Tip of the day: ${t.tip.text}`} className="gap-1">
      <Cap>Tip of the day</Cap>
      <Text className="text-[15px] leading-[21px] text-ink">{t.tip.text}</Text>
    </Card>
  );
}

function LatestMoment({ name }: { name: string }) {
  const m = useQuery(api.moments.latest);
  const now = useNow(60_000);
  if (!m) return null;
  const mins = Math.max(0, Math.round((now - m.createdAt) / 60_000));
  const ago = mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : mins < 1440 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} d ago`;
  const who = m.mine ? 'You' : name;
  const kind = m.type[0].toUpperCase() + m.type.slice(1);
  return (
    <Card onPress={() => router.push({ pathname: '/moment/[id]', params: { id: m._id } })} label={`Latest moment: ${who}, ${kind}, ${ago}`} className="flex-row items-center gap-3">
      <View className="size-14 items-center justify-center rounded-[14px]" style={{ backgroundColor: COL[m.type] }}><Icon name={ICO[m.type]} size={22} color="#fff" /></View>
      <View className="flex-1">
        <Cap>Latest moment</Cap>
        <Text className="font-bold text-ink">{who} · {kind}</Text>
        <Text numberOfLines={1} className="text-[13px] text-muted">{[m.placeName ?? m.caption, ago].filter(Boolean).join(' · ')}</Text>
      </View>
    </Card>
  );
}

// The next milestone or anniversary counting down; nothing to show until one is added.
function MilestoneCard() {
  const data = useQuery(api.milestones.list);
  const today = localDate(useNow(60_000));
  const next = (data?.milestones ?? [])
    .flatMap((m) => { const n = nextOccurrence(m.date, m.yearly, today); return n ? [{ ...n, title: m.title, years: m.yearly ? Math.round(daysBetween(m.date, n.date) / 365.25) : 0 }] : []; })
    .sort((a, b) => a.days - b.days)[0];
  if (!next) return null;
  const when = new Date(`${next.date}T12:00:00`).toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' });
  const sub = next.years ? `${when} · ${next.years} ${next.years === 1 ? 'year' : 'years'}` : when;
  return (
    <Card onPress={() => router.push('/milestones')} label={`${next.title}, ${next.days === 0 ? 'today' : `in ${next.days} days`}, ${sub}`} className="flex-row items-center gap-3">
      <View className="size-11 items-center justify-center rounded-[14px] bg-her/10"><Icon name="heart" size={22} color="ink" /></View>
      <View className="flex-1">
        <Text numberOfLines={1} className="font-bold text-ink">{next.title}</Text>
        <Text className="text-[13px] text-muted">{sub}</Text>
      </View>
      {next.days === 0 ? <Text className="font-serif text-[22px] font-semibold text-ink">Today</Text> : (
        <View className="items-center">
          <Text className="font-serif text-[26px] font-semibold text-ink">{next.days}</Text>
          <Text className="text-[13px] text-muted">{next.days === 1 ? 'day' : 'days'}</Text>
        </View>
      )}
    </Card>
  );
}

// Only while they share it. An estimate, said as one.
function CycleCard({ name }: { name: string }) {
  const data = useQuery(api.cycle.partner);
  const today = localDate(useNow(60_000));
  if (!data?.last) return null;
  const days = data.next ? daysBetween(today, data.next) : null;
  const title = days === null ? 'Not enough history for an estimate' : days > 1 ? `Period likely in ~${days} days (estimate)` : days >= -1 ? 'Period likely about now (estimate)' : `Period expected ~${-days} days ago (estimate)`;
  const { startDate, flow } = data.last;
  return (
    <Card className="flex-row items-center gap-3">
      <Icon name="drop" size={20} color="ink" />
      <View className="flex-1">
        <Text className="font-bold text-ink">{title}</Text>
        <Text className="text-[13px] text-muted">{`${name} · last started ${new Date(`${startDate}T12:00:00`).toLocaleDateString('en-IE', { day: 'numeric', month: 'short' })}${flow ? ` · ${flow} flow` : ''}`}</Text>
      </View>
    </Card>
  );
}

export default function Home() {
  const { top } = useSafeAreaInsets();
  const me = useQuery(api.users.me);
  const pair = useQuery(api.locations.pair);
  const name = me?.member?.partnerNickname ?? me?.partner?.name ?? 'Partner';
  const now = useNow();
  usePostWidgetSync();
  useCycleSync();
  const stale = !!pair?.partner && freshness(Math.max(0, now - pair.partner.recordedAt)) === 'stale';
  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-3 px-4 pb-8" contentContainerStyle={{ paddingTop: top + 6 }}>
      <View className="flex-row items-center justify-between pb-2">
        <Pressable
          accessibilityLabel="TwoGether"
          onLongPress={() => enterNaughty().then((ok) => ok && router.push('/naughty')).catch(() => {})}
          delayLongPress={1500}
        >
          <Logo />
        </Pressable>
        <View className="flex-row items-center gap-2">
          <Pressable accessibilityRole="button" accessibilityLabel="Activity" onPress={() => router.push('/activity')} className="size-10 items-center justify-center rounded-full border border-line bg-surf active:scale-95">
            <Icon name="bell" size={19} color="ink" />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" hitSlop={4} onPress={() => router.push('/settings')} className="active:scale-95">
            <Avatar who="him" size={40} letter={[...(me?.user.name ?? 'A')][0].toUpperCase()} />
          </Pressable>
        </View>
      </View>
      <VisitPrompt />
      <PartnerCard name={name} />
      {stale && <StaleHelp name={name} lastAt={pair.partner!.recordedAt} />}
      <NudgeButton name={name} />
      <MoodPicker mine={me?.user.mood} />
      <MetCard />
      <EventCard />
      <MilestoneCard />
      <CycleCard name={name} />
      <TipCard />
      <Card onPress={() => router.push('/together')} label="Together: challenges and quizzes" className="flex-row items-center gap-3">
        <Icon name="heart" size={20} color="ink" />
        <Text className="flex-1 font-bold text-ink">Together</Text>
        <Icon name="chev" size={17} color="muted" />
      </Card>
      <LatestMoment name={name} />
      <Card onPress={() => router.push('/post/new')} label="Send a photo, note or doodle to their widget" className="flex-row items-center gap-3">
        <Icon name="brush" size={20} color="ink" />
        <Text className="flex-1 font-bold text-ink">Send to their widget</Text>
        <Icon name="chev" size={17} color="muted" />
      </Card>
    </ScrollView>
  );
}
