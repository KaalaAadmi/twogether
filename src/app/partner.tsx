import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { router, Stack } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { useAskUpdate } from '@/components/AskUpdate';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { Avatar, Banner, Button, Card, Fresh, Group, Label, Row } from '@/components/ui';
import { ageLabel, clockSince, distanceLabel, freshness } from '@/lib/freshness';
import { useNow } from '@/lib/now';
import { people } from '@/lib/theme';

const hm = (ms: number) => new Date(ms).toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit', hour12: false });
const mins = (ms: number) => { const m = Math.max(0, Math.round(ms / 60_000)); return m < 1 ? 'now' : m < 60 ? `${m} min` : `${Math.round(m / 60)} h`; };

// Mockup `partner`: everything about her status in one place.
export default function Partner() {
  const pair = useQuery(api.locations.pair);
  const detail = useQuery(api.locations.partnerDetail);
  const now = useNow();
  const nudge = useMutation(api.nudges.send);
  const [toast, toastNode] = useToast(2600);
  const name = pair?.nickname ?? 'Partner';
  const p = pair?.partner;
  const age = p ? Math.max(0, now - p.recordedAt) : 0;
  const f = freshness(age);
  const { ask, line, asking } = useAskUpdate(p?.recordedAt);

  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          title: name,
          headerRight: () => (
            <Pressable accessibilityRole="button" accessibilityLabel="Edit nickname" hitSlop={8} onPress={() => router.push('/nickname')}>
              <Icon name="pen" size={19} color={people.him} />
            </Pressable>
          ),
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-4 pb-10 pt-2">
        {!p ? (
          <Card className="items-center gap-1 py-8"><Text className="font-bold text-ink">No location yet</Text><Text className="text-center text-[13px] text-muted">It appears once {name}’s phone has reported.</Text></Card>
        ) : (
          <>
            <View className="mt-2 items-center gap-1">
              <Avatar who="her" size={84} letter={[...name][0]} />
              <Text className={`mt-3 font-serif text-[36px] font-semibold ${f === 'stale' ? 'text-stale' : 'text-ink'}`}>{pair.distanceM === null ? '—' : `${f === 'stale' ? '≈ ' : ''}${distanceLabel(pair.distanceM)}`}</Text>
              <Fresh f={f} text={ageLabel(age)} />
            </View>
            <View className="mt-4">
              <Group>
                <Row icon="pin" title={p.placeName ?? 'Not at a saved place'} sub={p.stillSince && now - p.stillSince >= 10 * 60_000 ? `Here since ${clockSince(p.stillSince, now)}` : undefined} />
                <Row icon="batt" title="Battery" sub={p.charging ? 'Charging' : 'Not charging'} right={p.battery !== undefined ? <Text className="text-sm text-muted">{p.battery}%</Text> : undefined} />
                {!!pair.mood && <Row icon="smile" title="Mood" sub="They set this" right={<Text className="text-sm text-muted">{pair.mood}</Text>} />}
                <Row icon="clock" title="Last 3 updates" sub={detail?.recent.length ? detail.recent.map((t) => mins(now - t)).join(' · ') : 'None yet'} />
              </Group>
            </View>
            <Label>Today</Label>
            <View className="gap-2.5 rounded-[22px] bg-soft p-4">
              {detail?.today.length ? detail.today.map((e, i) => (
                <View key={i} className="flex-row items-center gap-3">
                  <View className="size-[9px] rounded-full bg-her" />
                  <Text className="text-sm text-ink"><Text className="font-bold">{hm(e.at)}</Text> {e.kind === 'enter' ? `arrived at ${e.name}` : `left ${e.name}`}</Text>
                </View>
              )) : <Text className="text-sm text-muted">No arrivals or departures yet today.</Text>}
            </View>
          </>
        )}
        {line && <View className="mt-4"><Banner kind="info">{line}</Banner></View>}
        <View className="mt-6 flex-row gap-2">
          <View className="flex-1">
            <Button kind="soft" label="Update" disabled={!p || asking} icon={<Icon name="refresh" size={18} color="ink" />}
              onPress={() => ask().then((m) => m && toast(m))} />
          </View>
          <View className="flex-1">
            <Button kind="rose" label="Nudge" icon={<Icon name="heart" size={18} color="#fff" />}
              onPress={() => nudge().then((r) => toast(r.sent ? 'Nudge delivered' : 'Easy there, just sent one'), () => toast('Couldn’t send. Check your connection'))} />
          </View>
        </View>
      </ScrollView>
      {toastNode}
    </View>
  );
}
