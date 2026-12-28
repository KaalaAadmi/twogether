import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation, useQuery } from 'convex/react';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { msg } from '@/lib/error';
import { people } from '@/lib/theme';

const VERDICTS = [['wear', 'Wear it'], ['tweak', 'Change one thing'], ['change', 'Change']] as const;

export default function MomentDetail() {
  const { id } = useLocalSearchParams<{ id: Id<'moments'> }>();
  const m = useQuery(api.moments.get, { id });
  const answer = useMutation(api.moments.answer);
  const comment = useMutation(api.moments.comment);
  const react = useMutation(api.moments.react);
  const remove = useMutation(api.moments.remove);
  const toMemory = useMutation(api.memories.fromMoment);
  const [text, setText] = useState('');
  if (m === undefined) return null;
  if (!m) return <Text className="p-5 text-muted">This moment no longer exists.</Text>;

  const fail = (e: unknown) => Alert.alert("Couldn't save", msg(e));
  const two = m.photos.length === 2;
  const answered = m.verdict !== null || m.pickedIndex !== null;
  const del = () =>
    Alert.alert('Delete this moment?', 'It disappears for both of you.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove({ id }).then(() => router.back()).catch(fail) },
    ]);
  const send = () => {
    const t = text.trim();
    if (t) comment({ id, text: t }).then(() => setText('')).catch(fail);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-bg" keyboardVerticalOffset={90}>
      <ScrollView contentContainerClassName="gap-3 p-5 pb-6" keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
        <View className="flex-row items-center justify-between">
          <Text className="font-bold text-ink">{m.mine ? 'You' : 'Them'} · {m.type}</Text>
          {m.mine && <Pressable accessibilityRole="button" accessibilityLabel="Delete moment" onPress={del} className="min-h-11 justify-center"><Text className="text-alert">Delete</Text></Pressable>}
        </View>
        <View className="flex-row gap-2">
          {m.photos.map((u, i) => {
            const picked = m.pickedIndex === i;
            const tappable = two && !m.mine && m.type === 'outfit';
            return (
              <Pressable key={u} disabled={!tappable} accessibilityRole={tappable ? 'button' : 'image'} accessibilityLabel={two ? `Photo ${'AB'[i]}${picked ? ', chosen' : ''}` : 'Photo'} onPress={() => answer({ id, pickedIndex: i }).catch(fail)} className="flex-1">
                <Image source={u} style={{ height: two ? 300 : 360, borderRadius: 16, borderWidth: picked ? 3 : 0, borderColor: '#E0558F' }} contentFit="cover" />
              </Pressable>
            );
          })}
        </View>
        <Pressable
          accessibilityRole="button" disabled={!!m.memoryId} accessibilityState={{ disabled: !!m.memoryId }}
          onPress={() => toMemory({ momentId: id }).then((mid) => router.push({ pathname: '/memory/[id]', params: { id: mid } })).catch(fail)}
          className="min-h-11 flex-row items-center gap-2 self-start"
        >
          <Icon name="heart" size={18} color={m.memoryId ? 'muted' : people.her} />
          <Text className={m.memoryId ? 'text-muted' : 'font-bold text-ink'}>{m.memoryId ? 'Saved to Memories' : 'Save to Memories'}</Text>
        </Pressable>
        {!!m.caption && <Text className="text-base text-ink">{m.caption}</Text>}
        {m.placeName && <Text className="text-muted">{m.placeName}</Text>}

        {m.type === 'outfit' && !two && (
          m.mine || answered ? (
            <Text accessibilityLiveRegion="polite" className="text-base font-bold text-accent">{answered ? VERDICTS.find((v) => v[0] === m.verdict)?.[1] : 'Waiting for a verdict'}</Text>
          ) : (
            <View className="gap-2">
              {VERDICTS.map(([k, l]) => (
                <Pressable key={k} accessibilityRole="button" onPress={() => answer({ id, verdict: k }).catch(fail)} className="min-h-12 items-center justify-center rounded-2xl border border-line bg-surf active:scale-[0.98]"><Text className="font-bold text-ink">{l}</Text></Pressable>
              ))}
            </View>
          )
        )}
        {two && <Text accessibilityLiveRegion="polite" className="text-base font-bold text-accent">{answered ? `Chose ${'AB'[m.pickedIndex ?? 0]}` : m.mine ? 'Waiting for a vote' : 'Tap the one you prefer'}</Text>}

        <View className="flex-row flex-wrap gap-2">
          {m.reactions.map((r) => (
            <Pressable key={r.emoji} accessibilityRole="button" accessibilityState={{ selected: r.mine }} accessibilityLabel={`React ${r.emoji}, ${r.n}`} onPress={() => react({ id, emoji: r.emoji }).catch(fail)} className={`min-h-11 justify-center rounded-full px-4 ${r.mine ? 'bg-accent' : 'bg-soft'}`}>
              <Text className={r.mine ? 'text-white' : 'text-ink'}>{r.emoji} {r.n}</Text>
            </Pressable>
          ))}
        </View>

        {m.comments.map((c) => (
          <View key={c._id} className="gap-0.5 border-t border-line pt-3">
            <Text className="text-xs font-bold text-muted">{c.mine ? 'You' : 'Them'}</Text>
            <Text className="text-ink">{c.text}</Text>
          </View>
        ))}
      </ScrollView>
      <View className="flex-row items-center gap-2 border-t border-line bg-bg p-3 pb-6">
        <TextInput accessibilityLabel="Add a comment" value={text} onChangeText={setText} maxLength={300} placeholder="Add a comment" placeholderTextColor="#9A8F97" onSubmitEditing={send} returnKeyType="send" className="min-h-11 flex-1 rounded-2xl border border-line bg-surf px-4 text-base text-ink" />
        <Pressable accessibilityRole="button" accessibilityLabel="Send comment" onPress={send} className="size-11 items-center justify-center rounded-full bg-ink"><Text className="font-bold text-bg">↑</Text></Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
