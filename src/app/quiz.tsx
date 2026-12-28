import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Avatar, Button } from '@/components/ui';
import { msg } from '@/lib/error';

export default function Quiz() {
  const quiz = useQuery(api.fun.quiz);
  const me = useQuery(api.users.me);
  const answer = useMutation(api.fun.answer);
  const [pick, setPick] = useState<number | null>(null);
  const [shown, setShown] = useState<string | null>(null); // the question whose result is on screen
  const [busy, setBusy] = useState(false);
  if (!quiz) return null;

  const name = me?.member?.partnerNickname ?? me?.partner?.name ?? 'Partner';
  const resultId = shown ?? (quiz.next ? null : quiz.compare[0]?._id ?? null);
  const result = quiz.compare.find((q) => q._id === resultId);

  if (result) {
    const matched = result.theirs === result.mine;
    return (
      <ScrollView className="bg-bg" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-4 pb-10">
        {result.theirs === null ? (
          <View accessibilityLiveRegion="polite" className="mt-2 items-center rounded-[22px] border border-line bg-surf p-4">
            <Icon name="clock" size={26} color="muted" />
            <Text className="mt-1 text-lg font-bold text-ink">Waiting for {name}</Text>
            <Text className="text-[13px] text-muted">You will see their answer once they have given theirs.</Text>
          </View>
        ) : matched ? (
          <View accessibilityLiveRegion="polite" className="mt-2 items-center rounded-[22px] bg-fresh p-4">
            <Icon name="check" size={26} color="#fff" width={3} />
            <Text className="mt-1 text-lg font-bold text-white">You matched!</Text>
          </View>
        ) : null}
        <Text className="mb-2 ml-1.5 mt-[18px] text-xs font-bold uppercase tracking-[0.9px] text-muted">{result.text}</Text>
        <View className="flex-row gap-2">
          {[['him', 'You said', result.mine], ['her', `${name} said`, result.theirs]].map(([who, label, i]) => (
            <View key={who as string} className="flex-1 items-center rounded-[22px] border border-line bg-surf p-4">
              <Avatar who={who as 'him' | 'her'} size={40} />
              <Text className="mt-2 text-[13px] text-muted">{label}</Text>
              <Text className="text-center font-bold text-ink">{i === null ? '…' : result.options[i as number]}</Text>
            </View>
          ))}
        </View>
        <View className="mt-6 flex-row gap-2">
          <View className="flex-1"><Button kind="soft" label="Add your own question" icon={<Icon name="plus" size={18} color="ink" />} onPress={() => router.push('/question-new')} /></View>
          {quiz.next && <View className="flex-1"><Button label="Next" onPress={() => { setShown(null); setPick(null); }} /></View>}
        </View>
        {!quiz.next && <Text className="mt-4 text-center text-[13px] text-muted">You have answered everything for now.</Text>}
      </ScrollView>
    );
  }

  const q = quiz.next;
  if (!q) return <Text className="bg-bg py-10 text-center text-muted">No questions yet.</Text>;

  const lockIn = () => {
    if (pick === null || busy) return;
    setBusy(true);
    answer({ questionId: q._id, index: pick })
      .then(() => setShown(q._id))
      .catch((e) => Alert.alert("Couldn't save", msg(e)))
      .finally(() => setBusy(false));
  };

  return (
    <ScrollView className="bg-bg" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-4 pb-10">
      <Text className="mt-2 text-right text-[13px] text-muted" accessibilityLabel={`Question ${quiz.answered + 1} of ${quiz.total}`}>{quiz.answered + 1} / {quiz.total}</Text>
      <View className="mt-1 h-1 rounded-sm bg-line"><View className="h-1 rounded-sm bg-ink" style={{ width: `${(quiz.answered / quiz.total) * 100}%` }} /></View>
      <Text accessibilityRole="header" className="mt-6 font-serif text-[25px] font-semibold leading-[29px] text-ink">{q.text}</Text>
      <View accessibilityRole="radiogroup" className="mt-4 gap-2">
        {q.options.map((o, i) => (
          <Pressable key={i} accessibilityRole="radio" accessibilityState={{ selected: pick === i }} onPress={() => setPick(i)}
            className={`min-h-[52px] justify-center rounded-[22px] bg-surf p-3.5 ${pick === i ? 'border-2 border-ink' : 'border border-line'}`}>
            <Text className="font-bold text-ink">{o}</Text>
          </Pressable>
        ))}
      </View>
      <View className="mt-8"><Button label="Lock in answer" disabled={pick === null || busy} onPress={lockIn} /></View>
    </ScrollView>
  );
}
