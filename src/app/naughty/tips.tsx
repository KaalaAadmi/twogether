import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';

import { AskMore } from '@/components/AskMore';
import { msg } from '@/lib/error';

export default function Tips() {
  const tips = useQuery(api.naughty.tips);
  const vote = useMutation(api.naughty.vote);
  const add = useMutation(api.naughty.addTip);
  const asked = useQuery(api.naughty.asked, { kind: 'spicyTips' });
  const ask = useMutation(api.naughty.askForMore);
  const [i, setI] = useState(() => Math.random());
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  if (!tips) return null;

  const tip = tips[Math.floor(i * tips.length)];
  const fail = (e: unknown) => Alert.alert("Couldn't save", msg(e));
  const next = () => setI(Math.random());

  return (
    <View className="flex-1 gap-4 bg-bg p-5">
      <View className="min-h-60 justify-between gap-4 rounded-[28px] bg-soft p-6">
        <Text className="text-xs font-bold uppercase text-accent">Spicy tip</Text>
        <Text accessibilityLiveRegion="polite" className="font-serif text-2xl font-semibold text-ink">{tip ? tip.text : 'No tips left. Add your own.'}</Text>
        {tip && (
          <View className="flex-row gap-2">
            <Pressable accessibilityRole="button" onPress={() => vote({ tipId: tip._id, vote: 1 }).catch(fail)} className={`min-h-11 justify-center rounded-full px-4 ${tip.loved ? 'bg-accent' : 'bg-surf'}`}><Text className={`font-semibold ${tip.loved ? 'text-white' : 'text-ink'}`}>♥ Love it</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => vote({ tipId: tip._id, vote: -1 }).then(next).catch(fail)} className="min-h-11 justify-center rounded-full bg-surf px-4"><Text className="font-semibold text-ink">Skip</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={next} className="min-h-11 justify-center rounded-full bg-surf px-4"><Text className="font-semibold text-ink">Next</Text></Pressable>
          </View>
        )}
      </View>
      {adding ? (
        <View className="gap-2">
          <TextInput accessibilityLabel="Your tip" value={text} onChangeText={setText} maxLength={200} multiline placeholder="Your tip" placeholderTextColor="#B08AA0" className="min-h-24 rounded-2xl border border-line bg-surf p-4 text-base text-ink" />
          <Pressable accessibilityRole="button" onPress={() => add({ text }).then(() => { setText(''); setAdding(false); }).catch(fail)} className="min-h-12 items-center justify-center rounded-2xl bg-accent"><Text className="font-bold text-white">Add</Text></Pressable>
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setAdding(true)} className="min-h-12 items-center justify-center rounded-2xl bg-soft"><Text className="font-bold text-ink">Add your own</Text></Pressable>
      )}
      <AskMore state={asked} onAsk={() => ask({ kind: 'spicyTips' }).catch((e) => Alert.alert("Couldn't ask", msg(e)))} />
    </View>
  );
}
