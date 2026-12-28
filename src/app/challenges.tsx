import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';
import { msg } from '@/lib/error';
import { people } from '@/lib/theme';

export default function Challenges() {
  const deck = useQuery(api.fun.challenges);
  const toggle = useMutation(api.fun.toggleChallenge);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  if (!deck) return null;
  const card = deck.length ? deck[seed % deck.length] : undefined;

  return (
    <ScrollView className="bg-bg" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-4 pb-10">
      {card ? (
        <>
          <View className="mt-2 min-h-[230px] justify-between rounded-[22px] bg-her-t p-[22px] py-[26px]">
            <Text className="text-[11px] font-bold uppercase tracking-[0.9px]" style={{ color: people.her }}>Today’s challenge</Text>
            <Text accessibilityLiveRegion="polite" className="my-4 font-serif text-[26px] font-semibold leading-[30px] text-ink">{card.text}</Text>
            <Pressable
              accessibilityRole="checkbox" accessibilityState={{ checked: card.done }}
              onPress={() => toggle({ id: card._id }).catch((e) => Alert.alert("Couldn't save", msg(e)))}
              className="min-h-11 flex-row items-center gap-3"
            >
              <View className={`size-[30px] items-center justify-center rounded-[10px] ${card.done ? 'bg-fresh' : 'bg-white'}`}>
                {card.done && <Icon name="check" size={18} color="#fff" width={3} />}
              </View>
              <Text className="font-bold text-ink">{card.done ? 'Done' : 'Mark as done'}</Text>
            </Pressable>
          </View>
          <View className="mt-4 flex-row gap-2">
            <View className="flex-1"><Button kind="soft" label="Skip" icon={<Icon name="repeat" size={18} color="ink" />} onPress={() => setSeed((s) => s + 1)} /></View>
            <View className="flex-1"><Button kind="sec" label="Draw another" icon={<Icon name="dice" size={18} color="ink" />} onPress={() => setSeed(Math.floor(Math.random() * 1e6))} /></View>
          </View>
        </>
      ) : <Text className="py-10 text-center text-muted">No challenges yet.</Text>}
      <Text className="mt-4 text-center text-[13px] text-muted">No streaks. Do what feels fun.</Text>
    </ScrollView>
  );
}
