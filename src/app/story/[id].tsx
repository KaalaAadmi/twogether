import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation, useQuery } from 'convex/react';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { RecordedPlayer, SpokenPlayer } from '@/components/StoryPlayer';
import { msg } from '@/lib/error';
import { ThemeVars } from '@/lib/theme';

type Story = NonNullable<ReturnType<typeof useQuery<typeof api.stories.get>>>;

export default function StoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useQuery(api.stories.get, { id });
  const remove = useMutation(api.stories.remove);
  const markRead = useMutation(api.stories.markRead);
  const done = useCallback(() => { markRead({ id }).catch(() => {}); }, [markRead, id]); // ponytail: a failed count is only a missed tally, not worth a message
  const { top } = useSafeAreaInsets();
  const del = () =>
    Alert.alert('Delete this story?', 'It’s removed for both of you.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove({ id: id as Id<'stories'> }).then(() => router.back()).catch((e) => Alert.alert("Couldn't delete", msg(e))) },
    ]);
  return (
    <ThemeVars dark>
      <StatusBar style="light" />
      <View className="flex-1 bg-bg" style={{ paddingTop: top }}>
        <View className="flex-row justify-between px-4 pt-2">
          {s?.deletable ? <Pressable accessibilityRole="button" accessibilityLabel="Delete story" onPress={del} className="size-11 items-center justify-center rounded-full active:opacity-60"><Icon name="trash" size={20} color="muted" /></Pressable> : <View />}
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} className="size-11 items-center justify-center rounded-full bg-soft active:opacity-60"><Icon name="x" size={20} color="ink" /></Pressable>
        </View>
        {s === undefined ? null : s ? <Player key={s._id} s={s} onDone={done} /> : <Text className="p-6 text-muted">This story no longer exists.</Text>}
      </View>
    </ThemeVars>
  );
}

function Player({ s, onDone }: { s: Story; onDone: () => void }) {
  const [url] = useState(s.audio); // the link is re-signed hourly; keep the first one so playback never reloads mid-story
  const sub = s.kind === 'generated' ? 'AI-written · about you two' : s.kind === 'library' ? 'Bedtime library' : s.by;
  if (url) return <RecordedPlayer url={url} title={s.title} seconds={s.seconds} sub={sub} onDone={onDone} />;
  if (s.text) return <SpokenPlayer text={s.text} title={s.title} seconds={s.seconds} sub={sub} onDone={onDone} />;
  return <Text className="p-6 text-muted">Nothing to play.</Text>;
}
