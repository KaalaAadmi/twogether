import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { msg } from '@/lib/error';

type Draft = { id?: Id<'notes'>; title: string; body: string };

// ponytail: online only by design (spicy notes are never stored offline); the list just waits for the network.
export default function SpicyNotes() {
  const notes = useQuery(api.naughty.notes);
  const save = useMutation(api.naughty.saveNote);
  const remove = useMutation(api.naughty.removeNote);
  const [d, setD] = useState<Draft | null>(null);
  if (!notes) return null;

  const submit = async () => {
    try { await save({ ...(d!.id && { id: d!.id }), title: d!.title, body: d!.body }); setD(null); } catch (e) { Alert.alert("Couldn't save", msg(e)); }
  };
  const del = () =>
    Alert.alert('Delete this note?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove({ id: d!.id! }).then(() => setD(null)).catch((e) => Alert.alert("Couldn't delete", msg(e))) },
    ]);

  return (
    <View className="flex-1 bg-bg">
      <ScrollView contentContainerClassName="gap-2 p-5" contentInsetAdjustmentBehavior="automatic">
        {notes.length === 0 && <Text className="py-10 text-center text-muted">Nothing here yet. Notes in this tab are only ever visible inside this mode.</Text>}
        {notes.map((n) => (
          <Pressable key={n._id} accessibilityRole="button" onPress={() => setD({ id: n._id, title: n.title, body: n.body })} className="gap-1 rounded-2xl bg-soft p-4 active:scale-[0.98]">
            <Text className="font-bold text-ink">{n.title}</Text>
            {!!n.body && <Text numberOfLines={2} className="text-muted">{n.body}</Text>}
          </Pressable>
        ))}
        <Text className="pt-4 text-center text-xs text-muted">Not stored offline.</Text>
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="New note" onPress={() => setD({ title: '', body: '' })} className="absolute bottom-5 right-5 size-14 items-center justify-center rounded-full bg-accent active:scale-95">
        <Text className="text-3xl text-white">+</Text>
      </Pressable>
      <Modal visible={!!d} animationType="slide" onRequestClose={() => setD(null)}>
        <View className="flex-1 gap-3 bg-bg p-5 pt-14">
          <TextInput accessibilityLabel="Title" value={d?.title ?? ''} onChangeText={(title) => setD((x) => x && { ...x, title })} maxLength={80} placeholder="Title" placeholderTextColor="#B08AA0" className="min-h-12 rounded-2xl border border-line bg-surf px-4 text-base text-ink" />
          <TextInput accessibilityLabel="Note" multiline value={d?.body ?? ''} onChangeText={(body) => setD((x) => x && { ...x, body })} maxLength={5000} placeholder="Write…" placeholderTextColor="#B08AA0" textAlignVertical="top" className="min-h-48 flex-1 rounded-2xl border border-line bg-surf p-4 text-base text-ink" />
          <Pressable accessibilityRole="button" onPress={submit} className="min-h-12 items-center justify-center rounded-2xl bg-accent"><Text className="font-bold text-white">Save</Text></Pressable>
          {d?.id && <Pressable accessibilityRole="button" onPress={del} className="min-h-12 items-center justify-center"><Text className="font-bold text-alert">Delete</Text></Pressable>}
          <Pressable accessibilityRole="button" onPress={() => setD(null)} className="min-h-12 items-center justify-center"><Text className="text-muted">Cancel</Text></Pressable>
        </View>
      </Modal>
    </View>
  );
}
