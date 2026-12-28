import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation, useQuery } from 'convex/react';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui';
import { msg } from '@/lib/error';

const INPUT = 'min-h-12 rounded-2xl border border-line bg-surf px-4 text-base text-ink';

export default function MemoryDetail() {
  const { id } = useLocalSearchParams<{ id: Id<'memories'> }>();
  const m = useQuery(api.memories.get, { id });
  if (m === undefined) return null;
  if (!m) return <Text className="p-5 text-muted">This memory no longer exists.</Text>;
  return <Form key={m._id} id={id} m={m} />;
}

function Form({ id, m }: { id: Id<'memories'>; m: { title: string; caption: string | null; date: string; placeName: string | null; photos: string[] } }) {
  const update = useMutation(api.memories.update);
  const remove = useMutation(api.memories.remove);
  const [title, setTitle] = useState(m.title);
  const [caption, setCaption] = useState(m.caption ?? '');
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) => { setBusy(false); Alert.alert("Couldn't save", msg(e)); };
  const save = () => { setBusy(true); update({ id, title, caption }).then(() => router.back()).catch(fail); };
  const del = () =>
    Alert.alert('Delete this memory?', 'It disappears for both of you.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove({ id }).then(() => router.back()).catch(fail) },
    ]);

  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-3 p-5 pb-10" keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
      {m.photos.map((u) => <Image key={u} source={u} style={{ height: 320, borderRadius: 16 }} contentFit="cover" accessibilityIgnoresInvertColors />)}
      <Text className="text-[13px] text-muted">{[m.placeName, new Date(`${m.date}T12:00:00`).toLocaleDateString('en-IE', { day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join(' · ')}</Text>
      <TextInput accessibilityLabel="Title" className={INPUT} value={title} onChangeText={setTitle} maxLength={80} />
      <TextInput accessibilityLabel="Note" className={`${INPUT} min-h-24 py-3`} value={caption} onChangeText={setCaption} maxLength={280} multiline placeholder="A few words to remember it by" placeholderTextColor="#9A8F97" textAlignVertical="top" />
      <View className="mt-2 gap-2">
        <Button label="Save" disabled={busy || !title.trim()} onPress={save} />
        <Button kind="ghost" label="Delete memory" onPress={del} />
      </View>
    </ScrollView>
  );
}
