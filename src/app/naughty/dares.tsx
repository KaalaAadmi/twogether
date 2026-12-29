import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import { AskMore } from '@/components/AskMore';
import { msg } from '@/lib/error';

const FILTERS = [['together', 'Together'], ['apart', 'Apart']] as const;

export default function Dares() {
  const deck = useQuery(api.naughty.dares);
  const complete = useMutation(api.naughty.completeDare);
  const skip = useMutation(api.naughty.skipDare);
  const asked = useQuery(api.naughty.asked, { kind: 'dares' });
  const ask = useMutation(api.naughty.askForMore);
  const [ctx, setCtx] = useState<'together' | 'apart'>('together');
  const [pick, setPick] = useState(() => Math.random());
  if (!deck) return null;

  const pool = deck.filter((c) => c.context === ctx || c.context === 'either');
  const fresh = pool.filter((c) => !c.done);
  const from = fresh.length ? fresh : pool;
  const card = from[Math.floor(pick * from.length)];

  return (
    <View className="flex-1 gap-4 bg-bg p-5">
      <View className="flex-row rounded-2xl bg-soft p-[3px]" accessibilityRole="radiogroup">
        {FILTERS.map(([k, l]) => (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: ctx === k }} onPress={() => setCtx(k)} className={`min-h-11 flex-1 items-center justify-center rounded-xl ${ctx === k ? 'bg-surf' : ''}`}>
            <Text className={ctx === k ? 'font-semibold text-ink' : 'text-muted'}>{l}</Text>
          </Pressable>
        ))}
      </View>
      {card ? (
        <View className="min-h-60 justify-between rounded-[28px] bg-soft p-6">
          <Text className="text-xs font-bold uppercase text-accent">{card.context === 'either' ? 'Either' : ctx}</Text>
          <Text accessibilityLiveRegion="polite" className="font-serif text-2xl font-semibold text-ink">{card.text}</Text>
          <Pressable
            accessibilityRole="checkbox" accessibilityState={{ checked: card.done }}
            onPress={() => complete({ id: card._id }).catch((e) => Alert.alert("Couldn't save", msg(e)))}
            className="min-h-11 flex-row items-center gap-3"
          >
            <View className={`size-7 items-center justify-center rounded-lg border border-accent ${card.done ? 'bg-accent' : ''}`}>{card.done && <Text className="text-white">✓</Text>}</View>
            <Text className="font-bold text-ink">{card.done ? 'Done' : 'Mark done'}</Text>
          </Pressable>
        </View>
      ) : <Text className="py-10 text-center text-muted">No dares yet. Run naughty:seed.</Text>}
      <Pressable accessibilityRole="button" onPress={() => setPick(Math.random())} className="min-h-12 items-center justify-center rounded-2xl bg-accent active:scale-[0.98]">
        <Text className="font-bold text-white">Draw another</Text>
      </Pressable>
      {card?.ai && (
        <Pressable accessibilityRole="button" onPress={() => skip({ id: card._id }).catch((e) => Alert.alert("Couldn't save", msg(e)))} className="min-h-11 items-center justify-center">
          <Text className="font-semibold text-muted">Not for us</Text>
        </Pressable>
      )}
      <AskMore state={asked} onAsk={() => ask({ kind: 'dares' }).catch((e) => Alert.alert("Couldn't ask", msg(e)))} />
    </View>
  );
}
