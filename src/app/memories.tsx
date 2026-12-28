import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useQuery } from 'convex/react';
import { Image } from 'expo-image';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { people } from '@/lib/theme';

const ui = { compassEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false };
const month = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-IE', { month: 'short', year: 'numeric' });
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric' });
type Mem = NonNullable<ReturnType<typeof useQuery<typeof api.memories.list>>>[number];
const open = (id: Id<'memories'>) => router.push({ pathname: '/memory/[id]', params: { id } });

function Thumb({ m, size }: { m: Mem; size?: number }) {
  const s = size ? { width: size, height: size, borderRadius: 14 } : { height: 150, borderRadius: 16 };
  return m.thumb
    ? <Image source={m.thumb} style={s} contentFit="cover" accessibilityIgnoresInvertColors />
    : <View style={s} className="items-center justify-center bg-her-t"><Icon name="heart" size={size ? 26 : 44} color={people.her} /></View>;
}

function MapView({ items }: { items: Mem[] }) {
  const [sel, setSel] = useState<Mem>();
  const pins = items.filter((m) => m.lat !== null && m.lng !== null);
  const first = pins[0];
  const camera = first ? { coordinates: { latitude: first.lat!, longitude: first.lng! }, zoom: pins.length > 1 ? 9 : 14 } : undefined;
  const pick = (e: { id?: string }) => setSel(pins.find((m) => m._id === e.id));
  const markers = pins.map((m) => ({ id: m._id, coordinates: { latitude: m.lat!, longitude: m.lng! }, title: m.title, tintColor: people.her }));
  if (!pins.length) return <Text className="p-10 text-center text-muted">No memories with a place yet.</Text>;
  return (
    <View className="flex-1">
      {Platform.OS === 'ios'
        ? <AppleMaps.View style={{ flex: 1 }} cameraPosition={camera} uiSettings={ui} markers={markers} onMarkerClick={pick} />
        : <GoogleMaps.View style={{ flex: 1 }} cameraPosition={camera} uiSettings={ui} markers={markers} onMarkerClick={pick} />}
      {sel && (
        <Pressable accessibilityRole="button" accessibilityLabel={`${sel.title}. Open memory`} onPress={() => open(sel._id)}
          className="absolute inset-x-3 bottom-3 flex-row items-center gap-3 rounded-[26px] bg-surf p-3.5" style={{ boxShadow: '0 12px 30px -12px rgba(0,0,0,0.4)' }}>
          <Thumb m={sel} size={70} />
          <View className="flex-1">
            <Text className="font-bold text-ink">{sel.title}</Text>
            <Text className="text-[13px] text-muted">{[sel.placeName, day(sel.date)].filter(Boolean).join(' · ')}</Text>
          </View>
        </Pressable>
      )}
    </View>
  );
}

export default function Memories() {
  const list = useQuery(api.memories.list);
  const [view, setView] = useState<'list' | 'map'>('list');
  if (!list) return null;

  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen options={{ headerRight: () => (
        <View accessibilityRole="radiogroup" className="w-[116px] flex-row rounded-xl bg-soft p-[3px]">
          {(['list', 'map'] as const).map((k) => (
            <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: view === k }} onPress={() => setView(k)} className={`h-8 flex-1 items-center justify-center rounded-[9px] ${view === k ? 'bg-surf' : ''}`}>
              <Text className={`text-[13px] ${view === k ? 'font-bold text-ink' : 'text-muted'}`}>{k === 'list' ? 'List' : 'Map'}</Text>
            </Pressable>
          ))}
        </View>
      ) }} />
      {view === 'map' ? <MapView items={list} /> : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-4 pb-10">
          {!list.length && <Text className="py-10 text-center text-muted">Nothing here yet. Open a moment and tap “Save to Memories”, or save a prompt when you are somewhere new together.</Text>}
          {list.map((m, i) => (
            <View key={m._id}>
              {(i === 0 || month(list[i - 1].date) !== month(m.date)) && <Text accessibilityRole="header" className="mb-2 mt-4 text-[11px] font-bold uppercase tracking-[0.9px] text-muted">{month(m.date)}</Text>}
              <Pressable accessibilityRole="button" accessibilityLabel={`${m.title}${m.placeName ? `, ${m.placeName}` : ''}, ${day(m.date)}`} onPress={() => open(m._id)} className="mb-2 rounded-[22px] border border-line bg-surf p-2.5 active:opacity-80">
                <Thumb m={m} />
                <View className="mt-2 flex-row items-center justify-between gap-2 px-1">
                  <Text className="flex-1 font-bold text-ink">{m.title}</Text>
                  {!!m.placeName && <View className="flex-row items-center gap-1"><Icon name="pin" size={13} color="muted" /><Text className="text-[13px] text-muted">{m.placeName}</Text></View>}
                </View>
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
