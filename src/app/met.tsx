import { api } from '@convex/_generated/api';
import { addDays, bestStreak } from '@convex/rules';
import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { msg } from '@/lib/error';
import { HEAT } from '@/lib/heat';

const GAP = 2;
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' });
const month = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-IE', { month: 'short' });
const hm = (ms: number) => new Date(ms).toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit', hour12: false });

export default function Met() {
  const { width } = useWindowDimensions();
  const [toast, toastNode] = useToast();
  const data = useQuery(api.met.summary);
  const [pick, setPick] = useState<string | null>(null);
  const setDay = useMutation(api.met.setDay);
  const [busy, setBusy] = useState(false);
  const last = data ? addDays(data.from, data.cells.length - 1) : '';
  const sel = pick ?? last;
  const detail = useQuery(api.met.day, data ? { date: sel } : 'skip');
  if (!data) return <View className="flex-1 bg-bg" />;

  const size = Math.floor((width - 40 - 32 - 25 * GAP) / 26);
  const step = (n: number) => { const d = addDays(sel, n); if (d >= data.from && d <= last) setPick(d); };
  const met = (detail?.count ?? 0) > 0;
  const save = async (v: boolean) => {
    setBusy(true);
    try { await setDay({ date: sel, met: v }); } catch (e) { toast(msg(e)); } finally { setBusy(false); }
  };

  return (
    <View className="flex-1 bg-bg">
      <ScrollView contentContainerClassName="gap-3 p-5 pb-16" contentInsetAdjustmentBehavior="automatic">
        <View>
          <Text accessibilityRole="header" className="font-serif text-[34px] font-semibold text-ink">{data.year} days</Text>
          <Text className="text-[13px] text-muted">together this year · best streak {bestStreak(data.cells)} {bestStreak(data.cells) === 1 ? 'day' : 'days'}</Text>
        </View>
        <View className="rounded-[22px] border border-line bg-surf p-4">
          <View className="mb-2 h-4">
            {data.cells.map((_, i) => {
              if (i % 7 || (i && month(addDays(data.from, i)) === month(addDays(data.from, i - 7)))) return null;
              return <Text key={i} className="absolute text-[11px] text-muted" style={{ left: (i / 7) * (size + GAP) }}>{month(addDays(data.from, i))}</Text>;
            })}
          </View>
          <View style={{ height: 7 * size + 6 * GAP, gap: GAP }} className="flex-col flex-wrap" accessibilityLabel="Heatmap of days you met">
            {data.cells.map((n, i) => {
              const d = addDays(data.from, i);
              return (
                <Pressable
                  key={d}
                  accessibilityRole="button"
                  accessibilityLabel={`${day(d)}, ${n ? 'met' : 'not met'}`}
                  accessibilityState={{ selected: d === sel }}
                  onPress={() => setPick(d)}
                  hitSlop={2}
                  style={{ width: size, height: size, borderWidth: d === sel ? 1.5 : 0 }}
                  className={`rounded-[3px] border-ink ${HEAT[n]}`}
                />
              );
            })}
          </View>
          <View className="mt-3 flex-row items-center justify-between">
            <Text className="text-xs text-muted">Dublin days</Text>
            <View className="flex-row items-center gap-1">
              <Text className="text-xs text-muted">Less</Text>
              {HEAT.map((c) => <View key={c} className={`size-[10px] rounded-[3px] ${c}`} />)}
              <Text className="text-xs text-muted">More</Text>
            </View>
          </View>
        </View>

        <View className="gap-3 rounded-[22px] border border-line bg-surf p-4">
          <View className="flex-row items-center">
            <Pressable accessibilityRole="button" accessibilityLabel="Previous day" onPress={() => step(-1)} disabled={sel <= data.from} className="size-11 items-center justify-center disabled:opacity-30"><Icon name="chevl" size={20} color="ink" /></Pressable>
            <Text accessibilityRole="header" className="flex-1 text-center font-bold text-ink">{day(sel)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Next day" onPress={() => step(1)} disabled={sel >= last} className="size-11 items-center justify-center disabled:opacity-30"><Icon name="chev" size={20} color="ink" /></Pressable>
          </View>
          {detail && (
            <>
              <Text className="text-center text-xs text-muted">{met ? (detail.manual ? 'Added by hand' : 'Counted automatically') : detail.manual ? 'Removed by hand' : 'Not met'}</Text>
              {detail.sessions.map((s) => (
                <View key={s.startAt} className="flex-row justify-between">
                  <Text className="text-ink">Time together</Text>
                  <Text className="font-mono text-muted">{hm(s.startAt)}–{hm(s.endAt)}</Text>
                </View>
              ))}
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => save(!met)}
                className="h-12 flex-row items-center justify-center gap-2 rounded-full bg-soft active:opacity-60 disabled:opacity-50"
              >
                <Icon name={met ? 'trash' : 'plus'} size={18} color="ink" />
                <Text className="font-semibold text-ink">{met ? 'Remove day' : 'Add a meet'}</Text>
              </Pressable>
            </>
          )}
        </View>
        <Text className="px-1.5 text-[13px] text-muted">A meeting is 150 m for 20+ min, 60+ min apart. Time when you’re both at your own homes isn’t counted. Edits by hand always win over automatic counting.</Text>
      </ScrollView>
      {toastNode}
    </View>
  );
}
