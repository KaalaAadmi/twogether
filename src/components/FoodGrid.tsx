import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { localDate, monthCells } from '@/lib/calendar';

type Row = { _id: string; createdAt: number; thumbs: string[]; caption?: string | null; placeName?: string | null };
const MONTH = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const open = (id: string) => router.push({ pathname: '/moment/[id]', params: { id } });

// ponytail: groups the (≤200) rows the list query already returned; older months stay empty past that cap.
export function FoodGrid({ rows }: { rows: Row[] }) {
  const [ym, setYm] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const byDay = new Map<string, Row>();
  for (const r of rows) { const k = localDate(r.createdAt); if (!byDay.has(k)) byDay.set(k, r); } // rows are newest first
  const shift = (n: number) => setYm(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const prefix = `${ym.y}-${String(ym.m + 1).padStart(2, '0')}`;
  const recent = rows.filter((r) => localDate(r.createdAt).startsWith(prefix));

  return (
    <ScrollView contentContainerClassName="gap-3 px-5 pb-28">
      <View className="flex-row items-center">
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => shift(-1)} className="size-11 items-center justify-center"><Icon name="chevl" size={20} color="ink" /></Pressable>
        <Text accessibilityRole="header" className="flex-1 text-center font-serif text-xl font-semibold text-ink">{MONTH.format(new Date(ym.y, ym.m, 1))}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => shift(1)} className="size-11 items-center justify-center"><Icon name="chev" size={20} color="ink" /></Pressable>
      </View>
      <View className="flex-row flex-wrap">
        {monthCells(ym.y, ym.m).map((d, i) => {
          const r = d ? byDay.get(d) : undefined;
          return (
            <View key={d ?? `x${i}`} style={{ width: '14.2857%', aspectRatio: 1, padding: 2 }}>
              {d && (r ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Meal on day ${Number(d.slice(8))}`} onPress={() => open(r._id)} className="flex-1 overflow-hidden rounded-xl bg-soft">
                  {!!r.thumbs[0] && <Image source={r.thumbs[0]} style={{ flex: 1 }} contentFit="cover" />}
                  <Text className="absolute left-1 top-0.5 text-[11px] font-bold text-white" style={{ textShadowColor: '#0008', textShadowRadius: 3 }}>{Number(d.slice(8))}</Text>
                </Pressable>
              ) : (
                <View className="flex-1 rounded-xl bg-soft/50 p-1"><Text className="text-[11px] text-muted">{Number(d.slice(8))}</Text></View>
              ))}
            </View>
          );
        })}
      </View>
      <Text className="mt-2 text-xs font-bold uppercase tracking-widest text-muted">Recent</Text>
      {recent.length === 0 && <Text className="py-4 text-center text-muted">No meals this month.</Text>}
      {recent.map((r) => (
        <Pressable key={r._id} accessibilityRole="button" accessibilityLabel={`Meal${r.placeName ? ` at ${r.placeName}` : ''}`} onPress={() => open(r._id)} className="min-h-14 flex-row items-center gap-3 rounded-2xl border border-line bg-surf p-2">
          {!!r.thumbs[0] && <Image source={r.thumbs[0]} style={{ width: 44, height: 44, borderRadius: 10 }} contentFit="cover" />}
          <View className="flex-1">
            <Text className="font-semibold text-ink" numberOfLines={1}>{r.placeName || r.caption || 'Meal'}</Text>
            <Text className="text-xs text-muted" numberOfLines={1}>{r.placeName && r.caption ? `${r.caption} · ` : ''}{Number(localDate(r.createdAt).slice(8))}</Text>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}
