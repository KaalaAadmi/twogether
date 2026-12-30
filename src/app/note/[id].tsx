import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, Linking, Pressable, ScrollView, Text, TextInput, View, type TextInputProps } from 'react-native';

import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { splitLink } from '@convex/rules';
import { useMutation, useQuery } from 'convex/react';

import { queued } from '@/lib/outbox';
import { OfflinePill } from '@/components/OfflinePill';
import { Icon } from '@/components/Icon';
import type { GlyphName } from '@/lib/glyphs';
import { NoteColors } from '@/components/NoteColors';

type ScrollViewHandle = NonNullable<React.ComponentProps<typeof ScrollView>['ref']> extends React.Ref<infer T> ? T : never;
const fail = () => Alert.alert("Couldn't save", 'Check your connection and try again.');
let seq = 0;
const OPT = 'optimistic-'; // placeholder id of an item the server hasn't confirmed yet
// A wish keeps its link apart from its words, the same way the server stores it.
const shape = (kind: string, text: string) => { const l: { text: string; url?: string } = kind === 'wishlist' ? splitLink(text) : { text }; return { text: l.text, url: l.url ?? null }; };

// Saves on blur and on leaving the screen, from its own state (event text is unreliable on multiline inputs), so an
// emptied line or a half-typed edit is never lost. Remounts when the server value changes (see `key` at call sites).
function Field({ value, onCommit, ...props }: { value: string; onCommit: (text: string) => void } & TextInputProps) {
  const [text, setText] = useState(value);
  const latest = useRef(value);
  const saved = useRef(value);
  const cb = useRef(onCommit);
  useEffect(() => {
    cb.current = onCommit;
  });
  const commit = () => {
    if (latest.current === saved.current) return;
    saved.current = latest.current;
    cb.current(latest.current);
  };
  useEffect(() => commit, []);
  return (
    <TextInput
      {...props}
      value={text}
      onChangeText={(t) => {
        latest.current = t;
        setText(t);
      }}
      onBlur={commit}
    />
  );
}

function Chip({ icon, label, onPress }: { icon: GlyphName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="h-[38px] flex-row items-center gap-1.5 rounded-full border border-line bg-surf px-3.5 active:scale-95">
      <Icon name={icon} size={16} color="ink" />
      <Text className="text-[13.5px] font-semibold text-ink">{label}</Text>
    </Pressable>
  );
}

export default function NoteScreen() {
  const { id } = useLocalSearchParams<{ id: Id<'notes'> }>();
  const note = useQuery(api.notes.get, { id });
  const setTitle = useMutation(api.notes.setTitle);
  const setBody = useMutation(api.notes.setBody);
  // Optimistic, so a grocery run works with no signal: the screen updates now and Convex replays the change on reconnect.
  const addBlock = queued('notes.addBlock', useMutation(api.notes.addBlock).withOptimisticUpdate((s, a) => {
    const cur = s.getQuery(api.notes.get, { id: a.noteId });
    if (cur) s.setQuery(api.notes.get, { id: a.noteId }, { ...cur, blocks: [...cur.blocks, { _id: `${OPT}${seq++}` as Id<'blocks'>, type: a.type, checked: false, ...shape(cur.kind, a.text.trim()) }] });
  }));
  const editBlock = queued('notes.editBlock', useMutation(api.notes.editBlock).withOptimisticUpdate((s, a) => {
    for (const { args, value } of s.getAllQueries(api.notes.get)) {
      if (!value?.blocks.some((b) => b._id === a.id)) continue;
      const blocks = value.blocks.flatMap((b) => {
        if (b._id !== a.id) return [b];
        const text = a.text === undefined ? b.text : a.text.trim();
        return text ? [{ ...b, ...(a.text !== undefined && shape(value.kind, text)), checked: a.checked ?? b.checked }] : []; // emptied = removed
      });
      s.setQuery(api.notes.get, args, { ...value, blocks });
    }
  }));
  const setPrivate = useMutation(api.notes.setPrivate);
  const togglePin = useMutation(api.notes.togglePin);
  const convert = useMutation(api.notes.convert);
  const clearTicked = useMutation(api.notes.clearTicked);
  const archive = useMutation(api.notes.archive);
  const setBought = queued('notes.setBought', useMutation(api.notes.setBought).withOptimisticUpdate((s, a) => {
    for (const { args, value } of s.getAllQueries(api.notes.get)) {
      if (value?.blocks.some((b) => b._id === a.id)) s.setQuery(api.notes.get, args, { ...value, blocks: value.blocks.map((b) => (b._id === a.id ? { ...b, checked: a.bought } : b)) });
    }
  }));
  const [draft, setDraft] = useState('');
  const scroll = useRef<ScrollViewHandle>(null);
  const grew = useRef(false);
  const viewH = useRef(0);

  if (note === undefined) return <View className="flex-1 bg-bg" accessibilityLabel="Loading" />;
  if (note === null) return <Text className="bg-bg p-5 text-muted">This note is no longer available.</Text>;

  const wish = note.kind === 'wishlist';
  const isList = note.kind === 'list';
  const items = isList || wish;
  // On a wishlist the owner sees no ticks; the partner's ticks mean "bought" (the server hides them from the owner).
  const canAdd = !wish || note.isOwner;
  // Ticked items drop to the bottom of a list (stable sort keeps their order).
  const left = note.blocks.filter((b) => b.type === 'check' && !b.checked).length;
  const run = (p: Promise<unknown>) => p.catch(fail);
  // Row key = text + nth repeat of it. Unlike the id it survives the optimistic id being swapped for the real one (no remount, no flicker),
  // and it still changes when the text changes, which is what makes Field pick up an edit from the other phone.
  const seen = new Map<string, number>();
  const keyOf = (text: string) => { const n = seen.get(text) ?? 0; seen.set(text, n + 1); return `${text}#${n}`; };

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    grew.current = true;
    addBlock({ noteId: id, type: 'check', text }).catch(() => {
      setDraft(text); // don't lose what was typed
      fail();
    });
  };

  return (
    <ScrollView
      ref={scroll}
      className="bg-bg"
      contentContainerClassName="gap-3 p-5 pb-10"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
      onLayout={(e) => { viewH.current = e.nativeEvent.layout.height; }}
      onContentSizeChange={(_, h) => {
        // After adding an item, keep the add field in view above the keyboard. Only when the list is taller than the visible area:
        // on a short list scrollToEnd computes a negative offset and the whole screen jumps up, then back.
        if (grew.current && h > viewH.current - (Keyboard.metrics()?.height ?? 0)) scroll.current?.scrollToEnd({ animated: true });
        grew.current = false;
      }}
    >
      <Field
        accessibilityLabel="Title"
        key={`t-${note.title}`}
        value={note.title}
        onCommit={(title) => run(setTitle({ id, title }))}
        placeholder="Title"
        placeholderTextColor="#9A8F97"
        maxLength={80}
        className="min-h-[52px] py-2 font-serif text-[26px] font-semibold text-ink"
      />

      {/* Actions sit above the content so a long list or the keyboard can never cover them. */}
      <View className="flex-row flex-wrap items-center gap-2">
        <Chip icon={note.pinned ? 'pin' : 'pinned'} label={note.pinned ? 'Unpin' : 'Pin'} onPress={() => run(togglePin({ id }))} />
        {!wish && note.isOwner && <Chip icon={note.private ? 'eye' : 'eyeoff'} label={note.private ? 'Share' : 'Private'} onPress={() => run(setPrivate({ id, private: !note.private }))} />}
        {!wish && <Chip icon="swap" label={isList ? 'To note' : 'To list'} onPress={() => run(convert({ id }))} />}
        {isList && <Chip icon="check" label="Clear ticked" onPress={() => run(clearTicked({ id }))} />}
        <Chip
          icon="trash"
          label="Delete"
          onPress={() =>
            Alert.alert('Delete this?', 'It disappears for both of you.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: () => archive({ id }).then(() => router.back(), fail) },
            ])
          }
        />
      </View>
      <OfflinePill />
      <NoteColors id={id} color={note.color} />
      <View className="flex-row items-center gap-2">
        <Text className="rounded-full bg-soft px-2.5 py-1 text-xs font-semibold text-muted">{wish ? 'Wishlist' : note.private ? 'Only you' : 'Shared'}</Text>
        {isList && <Text className="text-xs text-muted">{left} left of {note.blocks.length}</Text>}
        {wish && <Text className="text-xs text-muted">{note.isOwner ? `${note.blocks.length} wishes` : `${left} left to buy`}</Text>}
      </View>
      {wish && !note.isOwner && <Text className="rounded-2xl bg-soft p-3 text-[13px] text-muted">Tick things you have bought. They will not see it.</Text>}

      {items ? (
        <View className="gap-1">
          {note.blocks.map((b) => [b, keyOf(b.text)] as const).sort((x, y) => Number(x[0].checked) - Number(y[0].checked)).map(([b, k]) => (
            <View key={k} className="flex-row items-center gap-1">
              {wish && note.isOwner ? (
                <View className="size-11 items-center justify-center"><Icon name="gift" size={22} color="muted" /></View>
              ) : (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: b.checked }}
                  accessibilityLabel={wish ? `${b.text}, bought` : b.text}
                  hitSlop={8}
                  onPress={() => {
                    if (b._id.startsWith(OPT)) return; // not saved yet; no real id to edit
                    Haptics.selectionAsync();
                    run(wish ? setBought({ id: b._id, bought: !b.checked }) : editBlock({ id: b._id, checked: !b.checked }));
                  }}
                  className="size-11 items-center justify-center"
                >
                  <Icon name={b.checked ? 'boxon' : 'box'} size={24} color={b.checked ? '#2FA866' : '#7B7078'} />
                </Pressable>
              )}
              <View className="flex-1">
                <Field
                  accessibilityLabel="Item text"
                  value={b.text}
                  editable={canAdd}
                  onCommit={(text) => !b._id.startsWith(OPT) && run(editBlock({ id: b._id, text }))} // empty text removes the item
                  multiline
                  submitBehavior="blurAndSubmit"
                  maxLength={500}
                  className={`min-h-11 py-2 text-base ${b.checked ? 'text-muted line-through' : 'text-ink'}`}
                />
                {b.url && (
                  <Pressable accessibilityRole="link" accessibilityLabel={`Open link for ${b.text}`} onPress={() => Linking.openURL(b.url!).catch(() => Alert.alert("Couldn't open the link"))} className="-mt-1 min-h-8 flex-row items-center gap-1 pb-1">
                    <Icon name="link" size={12} color="#4A63D9" />
                    <Text numberOfLines={1} className="flex-1 text-xs text-[#4A63D9]">{b.url.replace(/^https?:\/\/(www\.)?/, '')}</Text>
                  </Pressable>
                )}
              </View>
            </View>
          ))}
          {canAdd && <View className="flex-row items-center gap-3 rounded-2xl bg-soft px-4">
            <Icon name="plus" size={18} color="muted" />
            <TextInput
              accessibilityLabel="Add item"
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={add}
              submitBehavior="submit"
              returnKeyType="next"
              maxLength={500}
              placeholder={wish ? 'Add a wish (paste a link too)' : 'Add item and press return'}
              placeholderTextColor="#9A8F97"
              className="min-h-11 flex-1 text-ink"
            />
          </View>}
        </View>
      ) : (
        <Field
          accessibilityLabel="Note"
          key={`b-${note.blocks[0]?.text ?? ''}`}
          value={note.blocks[0]?.text ?? ''}
          onCommit={(text) => run(setBody({ id, text }))}
          multiline
          scrollEnabled={false}
          maxLength={5000}
          placeholder="Note"
          placeholderTextColor="#9A8F97"
          textAlignVertical="top"
          className="min-h-[200px] text-base text-ink"
        />
      )}
    </ScrollView>
  );
}
