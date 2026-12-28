import { api } from '@convex/_generated/api';
import { mmss } from '@convex/rules';
import { useAction, useQuery } from 'convex/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, Group, Label, Row } from '@/components/ui';
import { msg } from '@/lib/error';

const open = (id: string) => router.push({ pathname: '/story/[id]', params: { id } });

export default function Stories() {
  const list = useQuery(api.stories.list);
  const generate = useAction(api.stories.generate);
  const [busy, setBusy] = useState(false);
  const write = () => { setBusy(true); generate().then(open).catch((e) => Alert.alert("Couldn't write a story", msg(e))).finally(() => setBusy(false)); };
  if (!list) return null;
  const { mine, library } = list;
  const tonight = mine[0] ?? library.find((l) => !l.reads) ?? library[0]; // newest of yours, else the first library story you haven't finished
  const times = (n: number) => (n ? `Read ${n}×` : 'New');
  return (
    <ScrollView className="bg-bg" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-4 pb-10">
      {tonight ? (
        // ponytail: solid colour where the mockup has a gradient (expo-linear-gradient isn't installed); fixed dark card, same in both themes
        <View className="mt-2 rounded-[22px] p-[18px]" style={{ backgroundColor: '#1f1730' }}>
          <Text className="text-[11px] font-bold uppercase tracking-[0.9px]" style={{ color: '#cbbfd6' }}>Tonight</Text>
          <Text className="mt-2 font-serif text-2xl font-semibold leading-[28px]" style={{ color: '#fff' }}>{tonight.title}</Text>
          <View className="mt-4 flex-row items-center gap-3">
            <Pressable accessibilityRole="button" accessibilityLabel={`Play ${tonight.title}`} onPress={() => open(tonight._id)} className="size-[52px] items-center justify-center rounded-full bg-white active:opacity-80">
              <Icon name="play" size={22} color="#221D24" />
            </Pressable>
            <View className="h-[5px] flex-1 rounded-full" style={{ backgroundColor: '#ffffff33' }} />
            <Text className="text-[13px]" style={{ color: '#cbbfd6' }}>{mmss(tonight.seconds)}</Text>
          </View>
        </View>
      ) : <Text className="py-10 text-center text-muted">No stories yet. Record one, or have one written.</Text>}
      {mine.length > 0 && (
        <>
          <Label>Yours</Label>
          <Group>
            {mine.map((s) => (
              <Row key={s._id} icon={s.kind === 'generated' ? 'spark' : 'mic'} title={s.kind === 'generated' ? `AI: ${s.title}` : s.title} sub={`${mmss(s.seconds)} · ${s.by} · ${times(s.reads)}`} onPress={() => open(s._id)} right={<Icon name="chev" size={17} color="muted" />} />
            ))}
          </Group>
        </>
      )}
      {library.length > 0 && (
        <>
          <Label>{`Bedtime library · ${library.filter((l) => l.reads).length} of ${library.length} read`}</Label>
          <Group>
            {library.map((s) => (
              <Row key={s._id} icon="book" title={s.title} sub={`${mmss(s.seconds)} · ${times(s.reads)}`} onPress={() => open(s._id)}
                right={s.reads ? <View className="size-6 items-center justify-center rounded-full bg-fresh"><Icon name="check" size={14} color="#fff" width={3} /></View> : <Icon name="chev" size={17} color="muted" />} />
            ))}
          </Group>
        </>
      )}
      <View className="mt-6 flex-row gap-2">
        <View className="flex-1"><Button kind="soft" label="Record" icon={<Icon name="mic" size={18} color="ink" />} onPress={() => router.push('/story/record')} /></View>
        <View className="flex-1"><Button label={busy ? 'Writing…' : 'Write with AI'} disabled={busy} icon={<Icon name="spark" size={18} color="bg" />} onPress={write} /></View>
      </View>
      {busy && <Text accessibilityLiveRegion="polite" className="mt-3 text-center text-[13px] text-muted">Writing a story about the two of you. This takes about 20 seconds.</Text>}
    </ScrollView>
  );
}
