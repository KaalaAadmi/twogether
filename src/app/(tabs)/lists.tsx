import { router } from 'expo-router';
import { useState } from 'react';

import { useNow } from '@/lib/now';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@convex/_generated/api';
import { goalProgress } from '@convex/rules';
import { useMutation, useQuery } from 'convex/react';

import { Chips } from '@/components/Chips';
import { OfflinePill } from '@/components/OfflinePill';
import { Ring } from '@/components/Ring';
import { palette, status, ThemeVars } from '@/lib/theme';
import { Icon } from '@/components/Icon';

type Item = NonNullable<ReturnType<typeof useQuery<typeof api.notes.list>>>[number];
const FILTERS = ['All', 'Lists', 'Notes', 'Wishlist', 'Goals'] as const;
const KIND = { Lists: 'list', Notes: 'note', Wishlist: 'wishlist', Goals: 'goal' } as const;
const GOAL_COLOR = { amount: status.fresh, checklist: '#4A63D9', deadline: '#E2546B' } as const;
const NEW = [
  { label: 'Note', hint: 'Text and checkboxes', icon: 'text' },
  { label: 'List', hint: 'Shared, tick as you go', icon: 'boxon' },
  { label: 'Wishlist', hint: 'Links, hide bought', icon: 'gift' },
  { label: 'Goal', hint: 'Amount, tasks or a date', icon: 'flag' },
] as const;

function Card({ n, onDelete, now }: { n: Item; onDelete: (n: Item) => void; now: number }) {
  const g = n.goal && goalProgress(n.goal, n.goal, now);
  const label = `${n.title || 'Untitled'}, ${n.kind}${n.private ? ', private' : ''}${n.kind === 'list' ? `, ${n.left} left` : ''}${g ? `, ${g.label}` : ''}`;
  const tint = n.color ? palette.light.muted : 'muted'; // pastel cards stay light in dark mode, so their text and icons must too
  const card = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityActions={[{ name: 'delete', label: 'Delete' }]}
      onAccessibilityAction={() => onDelete(n)}
      onPress={() => router.push(n.kind === 'goal' ? { pathname: '/goal/[id]', params: { id: n._id } } : { pathname: '/note/[id]', params: { id: n._id } })}
      onLongPress={() => onDelete(n)}
      className={`gap-2 rounded-[18px] border p-3.5 active:scale-[0.98] ${n.color ? 'border-transparent' : 'border-line bg-surf'}`}
      style={n.color ? { backgroundColor: n.color } : undefined}
    >
      <View className="flex-row items-center gap-1.5">
        <Text numberOfLines={1} className="flex-1 font-bold text-ink">{n.title || 'Untitled'}</Text>
        {n.private && <Icon name="eyeoff" size={15} color="#7C5CD8" />}
        {n.pinned && <Icon name="pin" size={14} color={tint} />}
      </View>
      {n.preview.map((b, i) => (
        <View key={i} className="flex-row items-center gap-2">
          {b.type === 'check' && <Icon name={b.checked ? 'boxon' : 'box'} size={16} color={tint} />}
          <Text numberOfLines={2} className={`flex-1 text-[13px] ${b.checked ? 'text-muted line-through' : 'text-ink'}`}>{b.text}</Text>
        </View>
      ))}
      {g && n.goal && (
        <View className="flex-row items-center gap-3">
          <Ring p={g.p} size={44} color={GOAL_COLOR[n.goal.goalType]} />
          <Text className="flex-1 text-[13px] text-muted">{g.label}</Text>
        </View>
      )}
      {!g && n.preview.length === 0 && <Text className="text-[13px] text-muted">Empty</Text>}
      {(n.kind === 'list' || n.kind === 'wishlist') && n.total > 0 && <Text className="text-xs text-muted">{n.left} left</Text>}
    </Pressable>
  );
  return <View className="mb-2">{n.color ? <ThemeVars light>{card}</ThemeVars> : card}</View>;
}

// Two columns, filled left-right so order is preserved without measuring heights.
function Grid({ items, onDelete, now }: { items: Item[]; onDelete: (n: Item) => void; now: number }) {
  return (
    <View className="flex-row gap-2">
      {[0, 1].map((c) => (
        <View key={c} className="flex-1">
          {items.filter((_, i) => i % 2 === c).map((n) => <Card key={n._id} n={n} onDelete={onDelete} now={now} />)}
        </View>
      ))}
    </View>
  );
}

export default function Lists() {
  const { top } = useSafeAreaInsets();
  const notes = useQuery(api.notes.list);
  const create = useMutation(api.notes.create);
  const archive = useMutation(api.notes.archive);
  const now = useNow(60_000);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [picking, setPicking] = useState(false);

  const add = (kind: 'note' | 'list' | 'wishlist') =>
    create({ kind })
      .then((id) => router.push({ pathname: '/note/[id]', params: { id } }))
      .catch(() => Alert.alert("Couldn't create", 'Check your connection and try again.'));

  const confirmDelete = (n: Item) =>
    Alert.alert(`Delete "${n.title || 'Untitled'}"?`, 'It disappears for both of you.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => archive({ id: n._id }).catch(() => Alert.alert("Couldn't delete", 'Check your connection and try again.')) },
    ]);

  const shown = (notes ?? []).filter((n) => filter === 'All' || n.kind === KIND[filter]);
  const pinned = shown.filter((n) => n.pinned);
  const rest = shown.filter((n) => !n.pinned);

  return (
    <View className="flex-1 bg-bg">
      <ScrollView contentContainerClassName="gap-3 px-5 pb-28" contentContainerStyle={{ paddingTop: top + 8 }}>
        <Text accessibilityRole="header" className="pb-1 font-serif text-3xl font-semibold text-ink">Lists</Text>
        <OfflinePill />
        <Chips items={FILTERS.map((f) => [f, f] as const)} value={filter} onChange={setFilter} />
        {shown.length > 0 && <Text className="text-xs text-muted">Hold a card to delete it.</Text>}
        {notes === undefined ? null : shown.length === 0 ? (
          <Text className="pt-6 text-center text-muted">Nothing here yet. Tap + to start a note, list, wishlist or goal.</Text>
        ) : (
          <>
            {pinned.length > 0 && <Text className="text-xs font-bold uppercase tracking-wider text-muted">Pinned</Text>}
            {pinned.length > 0 && <Grid items={pinned} onDelete={confirmDelete} now={now} />}
            {pinned.length > 0 && rest.length > 0 && <Text className="pt-2 text-xs font-bold uppercase tracking-wider text-muted">Everything</Text>}
            <Grid items={rest} onDelete={confirmDelete} now={now} />
          </>
        )}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="New note or list"
        onPress={() => setPicking(true)}
        className="absolute bottom-5 right-5 size-[58px] items-center justify-center rounded-[20px] bg-ink active:scale-95"
      >
        <Icon name="plus" size={28} color="bg" />
      </Pressable>
      <Modal transparent animationType="fade" visible={picking} onRequestClose={() => setPicking(false)}>
        <Pressable accessibilityLabel="Close" onPress={() => setPicking(false)} className="flex-1 justify-end bg-black/40">
          <View accessibilityViewIsModal className="rounded-t-[28px] bg-bg px-[18px] pb-9 pt-2.5">
            <View className="mb-3.5 h-[5px] w-[38px] self-center rounded-full bg-line" />
            <Text accessibilityRole="header" className="mb-3 font-serif text-xl font-semibold text-ink">Create</Text>
            <View className="flex-row flex-wrap gap-2.5">
              {NEW.map((o) => (
                <Pressable
                  key={o.label}
                  accessibilityRole="button"
                  accessibilityLabel={`${o.label}. ${o.hint}`}
                  onPress={() => {
                    setPicking(false);
                    if (o.label === 'Goal') router.push('/goal/new');
                    else add(o.label === 'Note' ? 'note' : o.label === 'List' ? 'list' : 'wishlist');
                  }}
                  className="min-h-[120px] w-[48.5%] rounded-[22px] border border-line bg-surf p-4 active:scale-[0.98]"
                >
                  <View className="size-10 items-center justify-center rounded-xl bg-soft"><Icon name={o.icon} size={20} color="ink" /></View>
                  <Text className="mt-3 font-bold text-ink">{o.label}</Text>
                  <Text className="text-xs text-muted">{o.hint}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}
