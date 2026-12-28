import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import { FlatList, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { useNow } from '@/lib/now';
import { people } from '@/lib/theme';

function when(at: number, now: number) {
  const d = new Date(at);
  if (new Date(now).toDateString() === d.toDateString()) return d.toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit', hour12: false });
  return now - at < 2 * 86_400_000 ? 'Yesterday' : d.toLocaleDateString('en-IE', { day: 'numeric', month: 'short' });
}

// Mockup `notif-list`: a quiet in-app history of arrive/leave, nudges and moments. Generic wording only.
export default function Activity() {
  const rows = useQuery(api.activity.list);
  const name = useQuery(api.locations.pair)?.nickname ?? 'Your partner';
  const now = useNow(60_000);
  return (
    <FlatList
      className="bg-bg"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="px-4 pb-10"
      data={rows ?? []}
      keyExtractor={(r) => r.key}
      ListEmptyComponent={rows === undefined ? undefined : <Text className="py-16 text-center text-muted">Nothing yet. Arrivals, nudges and shared moments show up here.</Text>}
      renderItem={({ item }) => (
        <View className="min-h-[54px] flex-row items-center gap-3 border-b border-line py-3">
          <View className="size-8 items-center justify-center rounded-[10px]" style={{ backgroundColor: `${people.her}22` }}><Icon name={item.icon} size={18} color={people.her} /></View>
          <Text className="flex-1 text-[15px] font-semibold text-ink">{name} {item.text}</Text>
          <Text className="text-[13px] text-muted">{when(item.at, now)}</Text>
        </View>
      )}
    />
  );
}
