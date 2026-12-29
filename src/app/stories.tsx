import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, Group, Label, Row } from '@/components/ui';
import { msg } from '@/lib/error';

const open = (id: string) => router.push({ pathname: '/story/[id]', params: { id } });

type Story = { _id: string; title: string; line: string; reads: number; recordedBy: string | null };

function Stories({ items }: { items: Story[] }) {
  return (
    <Group>
      {items.map((s) => {
        const badge = s.recordedBy && `Recorded by ${s.recordedBy}`;
        return (
          <Row key={s._id} title={s.title} sub={s.line || undefined} onPress={() => open(s._id)}
            label={[s.title, s.line, badge, s.reads ? `Read ${s.reads} times` : 'New'].filter(Boolean).join(', ')}
            below={badge ? <View className="mt-1 flex-row items-center gap-1 self-start rounded-full bg-soft px-2 py-0.5"><Icon name="mic" size={11} color="muted" /><Text className="text-[11px] font-semibold text-muted">{badge}</Text></View> : undefined}
            right={s.reads
              ? <><Text className="text-[12.5px] text-muted">{s.reads}×</Text><View className="size-6 items-center justify-center rounded-full bg-fresh"><Icon name="check" size={14} color="#fff" width={3} /></View></>
              : <Icon name="chev" size={17} color="muted" />} />
        );
      })}
    </Group>
  );
}

export default function BedtimeStories() {
  const list = useQuery(api.stories.list);
  const generate = useMutation(api.stories.generate);
  const job = useQuery(api.stories.writing);
  const [sending, setSending] = useState(false);
  const mine = useRef<string | null>(null); // the story I asked for here: open it when it arrives
  const busy = sending || job?.status === 'queued' || job?.status === 'running';
  const write = () => { setSending(true); generate().then((id) => { mine.current = id; }).catch((e) => Alert.alert("Couldn't write a story", msg(e))).finally(() => setSending(false)); };
  useFocusEffect(useCallback(() => {
    if (job && job._id === mine.current && job.storyId) { mine.current = null; open(job.storyId); }
  }, [job]));
  if (!list) return null;
  const { library, written, recordings } = list;
  const tonight = written[0] ?? library.find((l) => !l.reads) ?? library[0]; // newest written for you, else the first library story you haven't finished
  return (
    <ScrollView className="bg-bg" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-4 pb-10">
      {!!tonight && (
        // ponytail: solid colour where the mockup has a gradient (expo-linear-gradient isn't installed); fixed dark card, same in both themes
        <Pressable accessibilityRole="button" accessibilityLabel={`Read ${tonight.title}`} onPress={() => open(tonight._id)} className="mt-2 rounded-[22px] p-[18px] active:opacity-80" style={{ backgroundColor: '#1f1730' }}>
          <Text className="text-[11px] font-bold uppercase tracking-[0.9px]" style={{ color: '#cbbfd6' }}>Tonight</Text>
          <Text className="mt-2 font-serif text-2xl font-semibold leading-[28px]" style={{ color: '#fff' }}>{tonight.title}</Text>
          <Text numberOfLines={2} className="mt-2 text-[13px]" style={{ color: '#cbbfd6' }}>{tonight.line}</Text>
        </Pressable>
      )}
      {library.length > 0 && (
        <>
          <Label>{`Bedtime library · ${library.filter((l) => l.reads).length} of ${library.length} read`}</Label>
          <Stories items={library} />
        </>
      )}
      <Label>Written for us</Label>
      {written.length > 0 ? <Stories items={written} /> : <Text className="px-1 text-[13px] text-muted">Nothing yet. Have one written about the two of you.</Text>}
      <View className="mt-3"><Button label={busy ? 'Writing your story…' : 'Write with AI'} disabled={busy} icon={<Icon name="spark" size={18} color="bg" />} onPress={write} /></View>
      {busy && <Text accessibilityLiveRegion="polite" className="mt-3 text-center text-[13px] text-muted">Writing a story about the two of you. You can leave this screen; it will appear here. If the AI box is off, it waits.</Text>}
      {job?.status === 'failed' && <Text accessibilityLiveRegion="polite" className="mt-3 text-center text-[13px] text-alert">The last story couldn’t be written. Try again.</Text>}
      {recordings.length > 0 && (
        <>
          <Label>Our recordings</Label>
          <Stories items={recordings} />
        </>
      )}
    </ScrollView>
  );
}
