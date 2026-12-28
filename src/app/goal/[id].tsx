import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { goalProgress } from '@convex/rules';
import { useMutation, useQuery } from 'convex/react';

import { queued } from '@/lib/outbox';
import { OfflinePill } from '@/components/OfflinePill';
import { Ring } from '@/components/Ring';
import { useNow } from '@/lib/now';
import { status } from '@/lib/theme';
import { Icon } from '@/components/Icon';
import { NoteColors } from '@/components/NoteColors';

const COLOR = { amount: status.fresh, checklist: '#4A63D9', deadline: '#E2546B' } as const;
const fail = (e?: unknown) => Alert.alert("Couldn't save", e instanceof Error && !e.message.includes('Server Error') ? e.message : 'Check your connection and try again.');
const day = (t: number) => new Date(t).toLocaleDateString('en-IE', { day: 'numeric', month: 'short' });

export default function GoalScreen() {
  const { id } = useLocalSearchParams<{ id: Id<'notes'> }>();
  const goal = useQuery(api.goals.get, { id });
  const contribute = queued('goals.contribute', useMutation(api.goals.contribute));
  const removeContribution = useMutation(api.goals.removeContribution);
  const addBlock = queued('notes.addBlock', useMutation(api.notes.addBlock));
  const editBlock = queued('notes.editBlock', useMutation(api.notes.editBlock));
  const archive = useMutation(api.notes.archive);
  const now = useNow(60_000);
  const [draft, setDraft] = useState('');

  if (goal === undefined) return <View className="flex-1 bg-bg" accessibilityLabel="Loading" />;
  if (goal === null) return <Text className="bg-bg p-5 text-muted">This goal is no longer available.</Text>;

  const { stats } = goal;
  const { p, label } = goalProgress(stats, stats, now);
  const color = COLOR[stats.goalType];

  const add = () => {
    const n = Number(draft.replace(',', '.'));
    if (!(n > 0)) return Alert.alert('Enter an amount above 0');
    setDraft('');
    contribute({ id, amount: n }).catch((e) => {
      setDraft(draft); // keep what was typed
      fail(e);
    });
  };
  const addTask = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    addBlock({ noteId: id, type: 'check', text }).catch((e) => {
      setDraft(text);
      fail(e);
    });
  };

  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-3 p-5 pb-10" keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets contentInsetAdjustmentBehavior="automatic">
      <Text accessibilityRole="header" className="font-serif text-[26px] font-semibold text-ink">{goal.title}</Text>
      <OfflinePill />
      <NoteColors id={id} color={goal.color} />
      <View className="items-center gap-2 py-3">
        <Ring p={p} size={120} color={color} label={`${Math.round(p * 100)}%`} />
        <Text className="text-base font-semibold text-ink">{label}</Text>
        {stats.goalType === 'amount' && stats.dueDate && <Text className="text-xs text-muted">by {stats.dueDate}</Text>}
        {stats.goalType === 'deadline' && <Text className="text-xs text-muted">{stats.dueDate}</Text>}
      </View>

      {stats.goalType === 'amount' && (
        <>
          <View className="flex-row items-center gap-3 rounded-2xl bg-soft px-4">
            <Text className="text-muted">{stats.unit ?? ''}</Text>
            <TextInput accessibilityLabel="Contribution amount" value={draft} onChangeText={setDraft} onSubmitEditing={add} keyboardType="decimal-pad" maxLength={12} placeholder="Add a contribution" placeholderTextColor="#9A8F97" className="min-h-11 flex-1 text-ink" />
            <Pressable accessibilityRole="button" accessibilityLabel="Add contribution" onPress={add} className="size-11 items-center justify-center"><Icon name="plus" size={28} color="ink" /></Pressable>
          </View>
          <Text className="pt-2 text-xs font-bold uppercase tracking-wider text-muted">Contributions</Text>
          {goal.contributions.length === 0 && <Text className="text-muted">Nothing yet.</Text>}
          {goal.contributions.map((c) => (
            <Pressable
              key={c._id}
              accessibilityLabel={`${c.mine ? 'You' : 'Partner'} added ${stats.unit ?? ''}${c.amount} on ${day(c.at)}. Hold to remove.`}
              onLongPress={() =>
                Alert.alert('Remove this entry?', undefined, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Remove', style: 'destructive', onPress: () => removeContribution({ id: c._id }).catch(fail) },
                ])
              }
              className="min-h-12 flex-row items-center justify-between rounded-2xl border border-line bg-surf px-4"
            >
              <Text className="text-ink">{c.mine ? 'You' : 'Partner'} · {day(c.at)}</Text>
              <Text className="font-bold text-ink">+{stats.unit ?? ''}{c.amount}</Text>
            </Pressable>
          ))}
          {goal.contributions.length > 0 && <Text className="text-xs text-muted">Hold an entry to remove it.</Text>}
        </>
      )}

      {stats.goalType === 'checklist' && (
        <>
          {goal.tasks.map((t) => (
            <View key={t._id} className="flex-row items-center gap-1">
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: t.checked }}
                accessibilityLabel={t.text}
                onPress={() => {
                  Haptics.selectionAsync();
                  editBlock({ id: t._id, checked: !t.checked }).catch(fail);
                }}
                className="size-11 items-center justify-center"
              >
                <Icon name={t.checked ? 'boxon' : 'box'} size={24} color={t.checked ? '#2FA866' : '#7B7078'} />
              </Pressable>
              <Text className={`flex-1 py-2 text-base ${t.checked ? 'text-muted line-through' : 'text-ink'}`}>{t.text}</Text>
            </View>
          ))}
          <View className="flex-row items-center gap-3 rounded-2xl bg-soft px-4">
            <Icon name="plus" size={18} color="muted" />
            <TextInput accessibilityLabel="Add task" value={draft} onChangeText={setDraft} onSubmitEditing={addTask} submitBehavior="submit" returnKeyType="next" maxLength={500} placeholder="Add a task and press return" placeholderTextColor="#9A8F97" className="min-h-11 flex-1 text-ink" />
          </View>
        </>
      )}

      <Pressable
        accessibilityRole="button"
        onPress={() =>
          Alert.alert('Delete this goal?', 'It disappears for both of you.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => archive({ id }).then(() => router.back(), fail) },
          ])
        }
        className="mt-4 min-h-11 items-center justify-center rounded-2xl border border-line"
      >
        <Text className="font-semibold text-alert">Delete goal</Text>
      </Pressable>
    </ScrollView>
  );
}
