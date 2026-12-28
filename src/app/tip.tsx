import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Banner, Button, Cap, Group, Label, Row } from '@/components/ui';
import { msg } from '@/lib/error';
import { people } from '@/lib/theme';

// Mockup `tip`: the same tip for both of you, picked by date. Vote or add your own.
export default function Tip() {
  const t = useQuery(api.tips.today);
  const vote = useMutation(api.tips.vote);
  const add = useMutation(api.tips.add);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const day = t ? new Date(`${t.date}T12:00:00`).toLocaleDateString('en-IE', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
  const save = () => add({ text }).then(() => { setText(''); setAdding(false); }, (e) => setErr(msg(e)));
  return (
    <ScrollView className="bg-bg" contentContainerClassName="px-4 pb-10 pt-2" keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
      <Stack.Screen options={{ headerRight: () => <Pressable accessibilityRole="button" accessibilityLabel="Add a tip" hitSlop={8} onPress={() => setAdding(true)}><Icon name="plus" size={20} color={people.him} /></Pressable> }} />
      <View className="mt-2 rounded-[22px] bg-her-t px-[22px] py-7">
        <Text className="text-[11px] font-bold uppercase tracking-[0.9px]" style={{ color: people.her }}>{day}</Text>
        <Text accessibilityRole="header" className="mt-3 font-serif text-[25px] font-semibold leading-[30px] text-ink">{t === undefined ? '' : t.tip?.text ?? 'No tips left. Add one of your own.'}</Text>
        {!!t?.tip && (
          <View className="mt-6 flex-row gap-2">
            <Button sm kind="sec" label="Love it" icon={<Icon name="up" size={18} color={t.tip.loved ? people.her : 'ink'} />} onPress={() => vote({ tipId: t.tip!._id, vote: 1 }).catch(() => {})} />
            <Button sm kind="sec" label="Not for us" icon={<Icon name="down" size={18} color="ink" />} onPress={() => vote({ tipId: t.tip!._id, vote: -1 }).catch(() => {})} />
          </View>
        )}
      </View>
      <Label>Your own tips</Label>
      {t?.mine.length ? <Group>{t.mine.map((m) => <Row key={m._id} icon="spark" title={m.text} sub={`Added by ${m.by}`} />)}</Group> : <Text className="px-1.5 text-[13px] text-muted">Nothing yet.</Text>}
      {adding ? (
        <View className="mt-4 gap-2">
          <Cap>New tip</Cap>
          <TextInput accessibilityLabel="New tip" autoFocus value={text} onChangeText={(v) => { setText(v); setErr(''); }} maxLength={200} multiline placeholder="Picnic on the roof, no phones" placeholderTextColor="#9A8F97" className="min-h-[52px] rounded-2xl border-[1.5px] border-ink bg-surf px-4 py-3 text-base text-ink" />
          {!!err && <Banner kind="bad">{err}</Banner>}
          <Button label="Save tip" disabled={!text.trim()} onPress={save} />
        </View>
      ) : (
        <View className="mt-4"><Button kind="soft" label="Add a tip" icon={<Icon name="plus" size={18} color="ink" />} onPress={() => setAdding(true)} /></View>
      )}
    </ScrollView>
  );
}
