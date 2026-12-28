import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { api } from '@convex/_generated/api';
import { addDays, dublinDate } from '@convex/rules';
import { useMutation } from 'convex/react';

const TYPES = [
  { key: 'amount', label: 'Amount', hint: 'Save up to a number' },
  { key: 'checklist', label: 'Tasks', hint: 'Tick them off' },
  { key: 'deadline', label: 'Date', hint: 'Count down to a day' },
] as const;
// ponytail: a +/- stepper instead of a native picker (that needs a dev-client rebuild); swap in a picker if stepping gets tedious.
const STEPS = [[-30, '−1 month'], [-7, '−1 week'], [7, '+1 week'], [30, '+1 month']] as const;
const pretty = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export default function NewGoal() {
  const create = useMutation(api.goals.create);
  const [type, setType] = useState<(typeof TYPES)[number]['key']>('amount');
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [unit, setUnit] = useState('€');
  const [due, setDue] = useState(() => addDays(dublinDate(Date.now()), 30));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const n = Number(target.replace(',', '.'));
    if (!title.trim()) return Alert.alert('Give the goal a name');
    if (type === 'amount' && !(n > 0)) return Alert.alert('Enter a target amount above 0');
    setBusy(true);
    try {
      const id = await create({
        goalType: type,
        title,
        ...(type === 'amount' && { target: n, unit }),
        ...(type !== 'checklist' && { dueDate: due }), // amount goals may have a date too; only 'deadline' requires one
      });
      router.replace({ pathname: '/goal/[id]', params: { id } });
    } catch (e) {
      setBusy(false);
      Alert.alert("Couldn't create", e instanceof Error && !e.message.includes('Server Error') ? e.message : 'Check your connection and try again.');
    }
  };

  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-4 p-5 pb-10" keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
      <TextInput accessibilityLabel="Goal name" value={title} onChangeText={setTitle} maxLength={80} placeholder="Goal name, e.g. Japan 2027" placeholderTextColor="#9A8F97" className="min-h-12 rounded-2xl border border-line bg-surf px-4 text-base text-ink" />
      <View accessibilityRole="radiogroup" className="gap-2">
        {TYPES.map((t) => (
          <Pressable
            key={t.key}
            accessibilityRole="radio"
            accessibilityState={{ selected: type === t.key }}
            onPress={() => setType(t.key)}
            className={`min-h-14 justify-center rounded-2xl border px-4 ${type === t.key ? 'border-ink bg-soft' : 'border-line bg-surf'}`}
          >
            <Text className="font-bold text-ink">{t.label}</Text>
            <Text className="text-xs text-muted">{t.hint}</Text>
          </Pressable>
        ))}
      </View>
      {type === 'amount' && (
        <View className="flex-row gap-2">
          <TextInput accessibilityLabel="Currency symbol" value={unit} onChangeText={setUnit} maxLength={3} className="min-h-12 w-16 rounded-2xl border border-line bg-surf text-center text-base text-ink" />
          <TextInput accessibilityLabel="Target amount" value={target} onChangeText={setTarget} keyboardType="decimal-pad" maxLength={12} placeholder="Target, e.g. 4000" placeholderTextColor="#9A8F97" className="min-h-12 flex-1 rounded-2xl border border-line bg-surf px-4 text-base text-ink" />
        </View>
      )}
      {type !== 'checklist' && (
        <View className="gap-2 rounded-2xl border border-line bg-surf p-4">
          <Text className="text-xs text-muted">{type === 'deadline' ? 'Date' : 'Target date'}</Text>
          <Text accessibilityLiveRegion="polite" className="text-lg font-bold text-ink">{pretty(due)}</Text>
          <View className="flex-row gap-2">
            {STEPS.map(([n, l]) => (
              <Pressable
                key={l}
                accessibilityRole="button"
                accessibilityLabel={l}
                onPress={() => setDue((d) => (addDays(d, n) < dublinDate(Date.now()) ? d : addDays(d, n)))} // never before today
                className="min-h-11 flex-1 items-center justify-center rounded-xl bg-soft active:scale-95"
              >
                <Text className="text-xs font-semibold text-ink">{l}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      <Pressable accessibilityRole="button" disabled={busy} onPress={save} className="min-h-12 items-center justify-center rounded-2xl bg-ink active:scale-[0.98]" style={{ opacity: busy ? 0.5 : 1 }}>
        <Text className="font-bold text-bg">Create goal</Text>
      </Pressable>
    </ScrollView>
  );
}
