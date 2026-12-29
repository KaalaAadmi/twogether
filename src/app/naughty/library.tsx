import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { AskMore } from '@/components/AskMore';
import { msg } from '@/lib/error';

const TABS = ['All', 'Matches', 'Tried'] as const;

export default function Library() {
  const items = useQuery(api.naughty.positions);
  const mark = useMutation(api.naughty.mark);
  const skip = useMutation(api.naughty.skipPosition);
  const asked = useQuery(api.naughty.asked, { kind: 'positions' });
  const ask = useMutation(api.naughty.askForMore);
  const [tab, setTab] = useState<(typeof TABS)[number]>('All');
  if (!items) return null;

  const matches = items.filter((p) => p.match);
  const shown = tab === 'Matches' ? matches : tab === 'Tried' ? items.filter((p) => p.tried) : items;
  const set = (id: (typeof items)[number]['_id'], a: { wantToTry?: boolean; tried?: boolean }) =>
    mark({ positionId: id, ...a }).catch((e) => Alert.alert("Couldn't save", msg(e)));

  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-3 p-5" contentInsetAdjustmentBehavior="automatic">
      <View className="flex-row rounded-2xl bg-soft p-[3px]" accessibilityRole="radiogroup">
        {TABS.map((t) => (
          <Pressable key={t} accessibilityRole="radio" accessibilityState={{ selected: tab === t }} onPress={() => setTab(t)} className={`min-h-11 flex-1 items-center justify-center rounded-xl ${tab === t ? 'bg-surf' : ''}`}>
            <Text className={tab === t ? 'font-semibold text-ink' : 'text-muted'}>{t === 'Matches' ? `Matches ${matches.length}` : t}</Text>
          </Pressable>
        ))}
      </View>
      {shown.map((p) => (
        <View key={p._id} className={`gap-2 rounded-2xl p-4 ${p.match ? 'bg-accent/20' : 'bg-soft'}`}>
          <View className="flex-row items-center justify-between">
            <Text className="flex-1 text-base font-bold text-ink">{p.title}</Text>
            {p.match && <Text className="text-xs font-bold text-accent">You both want this</Text>}
          </View>
          <Text className="text-muted">{p.description}</Text>
          <View className="flex-row gap-2">
            <Pressable accessibilityRole="button" accessibilityState={{ selected: p.want }} onPress={() => set(p._id, { wantToTry: !p.want })} className={`min-h-11 justify-center rounded-full px-4 ${p.want ? 'bg-accent' : 'bg-surf'}`}>
              <Text className={`font-semibold ${p.want ? 'text-white' : 'text-ink'}`}>{p.want ? '♥ Want' : '♡ Mark'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: p.tried }} onPress={() => set(p._id, { tried: !p.tried })} className={`min-h-11 justify-center rounded-full px-4 ${p.tried ? 'bg-ink' : 'bg-surf'}`}>
              <Text className={`font-semibold ${p.tried ? 'text-bg' : 'text-ink'}`}>{p.tried ? '✓ Tried' : 'Tried?'}</Text>
            </Pressable>
            {p.ai && (
              <Pressable accessibilityRole="button" onPress={() => skip({ id: p._id }).catch((e) => Alert.alert("Couldn't save", msg(e)))} className="min-h-11 justify-center rounded-full bg-surf px-4">
                <Text className="font-semibold text-muted">Not for us</Text>
              </Pressable>
            )}
          </View>
        </View>
      ))}
      <AskMore state={asked} onAsk={() => ask({ kind: 'positions' }).catch((e) => Alert.alert("Couldn't ask", msg(e)))} />
      <Text className="px-2 text-center text-xs text-muted">Your partner’s marks are never shown. A card shows as a match only if you both marked it.</Text>
    </ScrollView>
  );
}
