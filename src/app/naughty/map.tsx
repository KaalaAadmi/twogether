// Places, typed in by hand. This screen must never ask the phone where it is (scripts/leak.check.ts checks).
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { COUNTRIES, countryName } from '@convex/countries';
import { pinkShade } from '@convex/rules';
import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Line, Pill } from '@/components/Pickers';
import { localDate } from '@/lib/calendar';
import { msg } from '@/lib/error';
import { PINK } from '@/lib/heat';
import { palette } from '@/lib/theme';
import { MAP_H, MAP_W, SHAPES } from '@/lib/worldMap';

type Draft = { id?: Id<'naughtyMapEntries'>; countryCode: string; city: string; date: number; search: string };
const pretty = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric' });
const INPUT = 'min-h-12 rounded-2xl border border-line bg-surf px-4 text-base text-ink';

export default function NaughtyMap() {
  const rows = useQuery(api.naughty.mapList);
  const add = useMutation(api.naughty.mapAdd);
  const update = useMutation(api.naughty.mapUpdate);
  const remove = useMutation(api.naughty.mapRemove);
  const [open, setOpen] = useState<string | null>(null); // country whose entries are showing
  const [d, setD] = useState<Draft | null>(null);
  if (!rows) return null;

  const count = new Map<string, number>();
  for (const r of rows) count.set(r.countryCode, (count.get(r.countryCode) ?? 0) + 1);
  const visited = [...count].sort((a, b) => b[1] - a[1]);
  const needle = d?.search.trim().toLowerCase() ?? '';
  const matches = needle ? COUNTRIES.filter(([code, name]) => name.toLowerCase().includes(needle) || code.toLowerCase() === needle).slice(0, 8) : [];
  const start = () => setD({ countryCode: open ?? '', city: '', date: Date.now(), search: '' });

  const save = async () => {
    if (!d) return;
    const a = { countryCode: d.countryCode, city: d.city, date: localDate(d.date) };
    try {
      await (d.id ? update({ id: d.id, ...a }) : add(a));
      setOpen(a.countryCode);
      setD(null);
    } catch (e) {
      Alert.alert("Couldn't save", msg(e));
    }
  };
  const del = (id: Id<'naughtyMapEntries'>) =>
    Alert.alert('Delete this entry?', 'It goes for both of you.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove({ id }).catch((e) => Alert.alert("Couldn't delete", msg(e))) },
    ]);

  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-3 p-5">
      <View className="rounded-[22px] border border-line bg-surf p-2">
        <Svg width="100%" style={{ aspectRatio: MAP_W / MAP_H }} viewBox={`0 0 ${MAP_W} ${MAP_H}`} accessibilityLabel={`World map, ${visited.length} ${visited.length === 1 ? 'country' : 'countries'} shaded. The list below has the same places.`}>
          {Object.entries(SHAPES).map(([code, path]) => (
            <Path key={code} d={path} fill={PINK[pinkShade(count.get(code) ?? 0)]} stroke={open === code ? '#fff' : palette.naughty.line} strokeWidth={open === code ? 2 : 0.6} onPress={() => setOpen(code)} />
          ))}
        </Svg>
      </View>
      <Pressable accessibilityRole="button" onPress={start} className="min-h-12 items-center justify-center rounded-full bg-accent active:scale-[0.98]">
        <Text className="font-bold text-white">{open ? `Add in ${countryName(open)}` : 'Add a place'}</Text>
      </Pressable>

      {open && !count.has(open) && <Text className="text-center text-muted">{countryName(open)}: nothing yet.</Text>}
      {visited.map(([code, n]) => (
        <View key={code} className="rounded-[18px] border border-line bg-surf px-4">
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === code }} onPress={() => setOpen(open === code ? null : code)} className="min-h-12 flex-row items-center gap-3">
            <View className="size-3 rounded-full" style={{ backgroundColor: PINK[pinkShade(n)] }} />
            <Text className="flex-1 font-bold text-ink">{countryName(code) ?? code}</Text>
            <Text className="text-muted">{n}</Text>
          </Pressable>
          {open === code && rows.filter((r) => r.countryCode === code).map((r) => (
            <View key={r._id} className="min-h-12 flex-row items-center gap-3 border-t border-line">
              <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${r.city || 'entry'}, ${pretty(r.date)}`} onPress={() => setD({ id: r._id, countryCode: code, city: r.city, date: Date.parse(`${r.date}T12:00:00`), search: '' })} className="min-h-12 flex-1 justify-center">
                <Text className="text-ink">{r.city || 'Somewhere'}</Text>
                <Text className="text-xs text-muted">{pretty(r.date)}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${r.city || 'entry'}, ${pretty(r.date)}`} onPress={() => del(r._id)} className="min-h-11 justify-center"><Text className="text-muted">Delete</Text></Pressable>
            </View>
          ))}
        </View>
      ))}
      <Text className="px-2 text-center text-xs text-muted">Typed in by you. Your location is never read. Never in widgets, notifications or Google.</Text>

      <Modal visible={!!d} animationType="slide" onRequestClose={() => setD(null)}>
        <ScrollView className="bg-surf" contentContainerClassName="gap-3 p-5 pt-16" keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" className="text-lg font-bold text-ink">{d?.id ? 'Edit place' : 'Add a place'}</Text>
          {d?.countryCode ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Country ${countryName(d.countryCode)}, change`} onPress={() => setD({ ...d, countryCode: '', search: '' })} className={`${INPUT} flex-row items-center justify-between`}>
              <Text className="text-ink">{countryName(d.countryCode)}</Text>
              <Text className="text-accent">Change</Text>
            </Pressable>
          ) : (
            <View className="gap-1">
              <TextInput accessibilityLabel="Search countries" autoFocus value={d?.search ?? ''} onChangeText={(search) => setD((x) => x && { ...x, search })} autoCorrect={false} placeholder="Search countries" placeholderTextColor="#B08AA0" className={INPUT} />
              {matches.map(([code, name]) => (
                <Pressable key={code} accessibilityRole="button" onPress={() => setD((x) => x && { ...x, countryCode: code })} className="min-h-11 justify-center px-4"><Text className="text-ink">{name}</Text></Pressable>
              ))}
            </View>
          )}
          <TextInput accessibilityLabel="City, optional" value={d?.city ?? ''} onChangeText={(city) => setD((x) => x && { ...x, city })} maxLength={80} placeholder="City (optional)" placeholderTextColor="#B08AA0" className={INPUT} />
          <View className="overflow-hidden rounded-2xl border border-line">
            {d && <Line label="Date"><Pill label="Date" mode="date" value={d.date} onChange={(ms) => setD((x) => x && { ...x, date: Math.min(ms, Date.now()) })} text={pretty(localDate(d.date))} /></Line>}
          </View>
          <Pressable accessibilityRole="button" onPress={save} className="min-h-12 items-center justify-center rounded-full bg-accent"><Text className="font-bold text-white">Save</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => setD(null)} className="min-h-11 items-center justify-center"><Text className="text-muted">Cancel</Text></Pressable>
        </ScrollView>
      </Modal>
    </ScrollView>
  );
}
