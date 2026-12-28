import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chips } from '@/components/Chips';
import { FoodGrid } from '@/components/FoodGrid';
import { Icon } from '@/components/Icon';
import { useNow } from '@/lib/now';

const FILTERS = [['all', 'All'], ['outfit', 'Outfit'], ['food', 'Food'], ['general', 'General']] as const;
type Filter = (typeof FILTERS)[number][0];
const ago = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60_000));
  return m < 1 ? 'now' : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`;
};
const ICON = { outfit: 'shirt', food: 'food', general: 'star' } as const;

export default function Moments() {
  const { top } = useSafeAreaInsets();
  const now = useNow();
  const [filter, setFilter] = useState<Filter>('all');
  const [find, setFind] = useState<string | null>(null); // null = search closed
  const [grid, setGrid] = useState(true);
  const showGrid = filter === 'food' && grid && !find?.trim();
  const rows = useQuery(api.moments.list, { ...(filter !== 'all' && { type: filter }), ...(find?.trim() && { search: find }) });

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: top + 8 }}>
      <View className="flex-row items-center gap-2 px-5 pb-2">
        {find === null ? (
          <>
            <Text accessibilityRole="header" className="flex-1 font-serif text-3xl font-semibold text-ink">Moments</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={() => setFind('')} className="size-11 items-center justify-center rounded-full bg-soft"><Icon name="search" size={19} color="ink" /></Pressable>
          </>
        ) : (
          <>
            <TextInput accessibilityLabel="Search by place or caption" autoFocus value={find} onChangeText={setFind} placeholder="Place or caption" placeholderTextColor="#9A8F97" className="min-h-11 flex-1 rounded-2xl border border-line bg-surf px-4 text-base text-ink" />
            <Pressable accessibilityRole="button" onPress={() => setFind(null)} className="min-h-11 justify-center px-2"><Text className="font-semibold text-accent">Cancel</Text></Pressable>
          </>
        )}
      </View>
      <View className="flex-row items-center gap-2 px-5 pb-2">
        <View className="flex-1"><Chips items={FILTERS} value={filter} onChange={setFilter} /></View>
        {filter === 'food' && (
          <Pressable accessibilityRole="button" accessibilityLabel={grid ? 'Show as list' : 'Show as grid'} onPress={() => setGrid(!grid)} className="size-11 items-center justify-center rounded-full bg-soft"><Icon name={grid ? 'list' : 'grid'} size={19} color="ink" /></Pressable>
        )}
      </View>
      {showGrid ? <FoodGrid rows={rows ?? []} /> : <FlatList
        data={rows ?? []}
        keyExtractor={(m) => m._id}
        contentContainerClassName="gap-3 px-5 pb-28"
        ListEmptyComponent={rows === undefined ? undefined : (
          <View className="items-center gap-2 py-20">
            <Text className="text-lg font-bold text-ink">{find?.trim() ? 'No matches' : 'Nothing here yet'}</Text>
            <Text className="text-center text-muted">Post an outfit, a meal or anything small from your day.</Text>
          </View>
        )}
        renderItem={({ item: m }) => (
          <Pressable accessibilityRole="button" accessibilityLabel={`${m.type} moment${m.caption ? `: ${m.caption}` : ''}`} onPress={() => router.push({ pathname: '/moment/[id]', params: { id: m._id } })} className="gap-2 rounded-[22px] border border-line bg-surf p-3 active:scale-[0.99]">
            <View className="flex-row items-center gap-2">
              <Text className="font-bold text-ink">{m.mine ? 'You' : 'Them'}</Text>
              <View className="flex-row items-center gap-1 rounded-full bg-soft px-2 py-1"><Icon name={ICON[m.type]} size={11} color="muted" /><Text className="text-xs text-muted">{m.type}</Text></View>
              <Text className="ml-auto text-xs text-muted">{ago(now - m.createdAt)}</Text>
            </View>
            <View className="flex-row gap-1">
              {m.thumbs.map((u) => <Image key={u} source={u} accessibilityLabel="Photo" style={{ flex: 1, height: 190, borderRadius: 14 }} contentFit="cover" />)}
            </View>
            {!!m.caption && <Text className="text-ink">{m.caption}</Text>}
            {m.placeName && <Text className="text-xs text-muted">{m.placeName}</Text>}
            <View className="flex-row items-center gap-2">
              {m.reactions.map((r) => <Text key={r.emoji} className="rounded-full bg-soft px-2 py-1 text-xs text-ink">{r.emoji} {r.n}</Text>)}
              {m.verdict && <Text className="text-xs font-semibold text-accent">{VERDICT[m.verdict] ?? m.verdict}</Text>}
              <Text className="ml-auto text-xs text-muted">{m.comments} comments</Text>
            </View>
          </Pressable>
        )}
      />}
      <Pressable accessibilityRole="button" accessibilityLabel="New moment" onPress={() => router.push('/moment/new')} className="absolute bottom-6 right-5 size-14 items-center justify-center rounded-full bg-accent active:scale-95">
        <Icon name="cam" size={26} color="#fff" />
      </Pressable>
    </View>
  );
}

const VERDICT: Record<string, string> = { wear: 'Wear it', tweak: 'Change one thing', change: 'Change' };
