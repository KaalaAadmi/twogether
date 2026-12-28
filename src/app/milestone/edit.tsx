import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';

import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useAction, useQuery } from 'convex/react';

import { Line, Pill } from '@/components/Pickers';
import { localDate } from '@/lib/calendar';
import { msg } from '@/lib/error';

const KINDS = [
  ['met', 'The day we met'], ['first_date', 'First date'], ['together_since', 'Together since'], ['custom', 'Something else'],
] as const;
type Kind = (typeof KINDS)[number][0];
const dateLabel = (ms: number) => new Date(ms).toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

// New milestone, or edit when `id` is given. `kind` pre-selects a type for a new one.
export default function EditMilestone() {
  const { id, kind } = useLocalSearchParams<{ id?: string; kind?: Kind }>();
  const data = useQuery(api.milestones.list);
  if (data === undefined) return null;
  const init = id ? data?.milestones.find((m) => m._id === id) : undefined;
  if (id && !init) return <Text className="p-5 text-muted">This milestone no longer exists.</Text>;
  return <Form key={id ?? 'new'} init={init} kind0={kind} />;
}

function Form({ init, kind0 }: { init?: { _id: Id<'milestones'>; kind: Kind; title: string; date: string; yearly: boolean }; kind0?: Kind }) {
  const save = useAction(api.milestones.save);
  const remove = useAction(api.milestones.remove);
  const [kind, setKind] = useState<Kind>(init?.kind ?? kind0 ?? 'met');
  const [title, setTitle] = useState(init?.kind === 'custom' ? init.title : '');
  const [date, setDate] = useState(() => (init ? Date.parse(`${init.date}T12:00:00`) : Date.now()));
  const [yearly, setYearly] = useState(init?.yearly ?? true);
  const [busy, setBusy] = useState(false);
  const custom = kind === 'custom';

  const submit = async () => {
    setBusy(true);
    try {
      await save({ ...(init && { id: init._id }), kind, title: custom ? title : KINDS.find((k) => k[0] === kind)![1], date: localDate(date), yearly: custom ? yearly : true });
      router.back();
    } catch (e) {
      setBusy(false);
      Alert.alert("Couldn't save", msg(e));
    }
  };
  const del = () =>
    Alert.alert(`Delete "${init!.title}"?`, 'It also disappears from the shared Google calendar.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { setBusy(true); try { await remove({ id: init!._id }); router.back(); } catch (e) { setBusy(false); Alert.alert("Couldn't delete", msg(e)); } } },
    ]);

  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-4 p-5 pb-10" keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
      {!init && (
        <View accessibilityRole="radiogroup" className="gap-2">
          {KINDS.map(([k, label]) => (
            <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: kind === k }} onPress={() => setKind(k)} className={`min-h-12 justify-center rounded-2xl border px-4 ${kind === k ? 'border-ink bg-soft' : 'border-line bg-surf'}`}>
              <Text className="font-bold text-ink">{label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {custom && <TextInput accessibilityLabel="Name" value={title} onChangeText={setTitle} maxLength={60} placeholder="Name, e.g. Mum's birthday" placeholderTextColor="#9A8F97" className="min-h-12 rounded-2xl border border-line bg-surf px-4 text-base text-ink" />}
      <View className="overflow-hidden rounded-2xl border border-line bg-surf">
        <Line label="Date"><Pill label="Date" mode="date" value={date} onChange={setDate} text={dateLabel(date)} /></Line>
        {custom && <><View className="h-px bg-line" /><Line label="Repeats every year"><Switch accessibilityLabel="Repeats every year" className="self-center" value={yearly} onValueChange={setYearly} /></Line></>}
      </View>
      <Text className="text-xs text-muted">{custom && !yearly ? 'Added to the shared Google calendar once.' : 'Added to the shared Google calendar and repeats every year.'}</Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={submit} className="min-h-12 items-center justify-center rounded-2xl bg-ink active:scale-[0.98]" style={{ opacity: busy ? 0.5 : 1 }}>
        <Text className="font-bold text-bg">{busy ? 'Saving…' : 'Save'}</Text>
      </Pressable>
      {init && <Pressable accessibilityRole="button" disabled={busy} onPress={del} className="min-h-12 items-center justify-center rounded-2xl border border-line bg-surf active:scale-[0.98]"><Text className="font-bold text-alert">Delete</Text></Pressable>}
    </ScrollView>
  );
}
