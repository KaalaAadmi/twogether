import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import { Button, Group, Label, Row } from '@/components/ui';
import { msg } from '@/lib/error';
import { healthAvailable, openHealth, readPeriods, requestHealth } from '@/lib/health';

const LEVELS = [['dates', 'Dates only', 'When each period started and ended'], ['dates_flow', 'Dates and flow', 'Also light, medium or heavy']] as const;

// Her side of period sharing. Off until she picks a level; turning it off deletes the server copy at once.
export default function Cycle() {
  const mine = useQuery(api.cycle.mine);
  const setLevel = useMutation(api.cycle.setLevel);
  const stop = useMutation(api.cycle.stop);
  const upload = useMutation(api.cycle.upload);
  const [busy, setBusy] = useState(false);
  const [empty, setEmpty] = useState(false);

  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    try {
      await f();
    } catch (e) {
      Alert.alert("That didn't work", msg(e));
    }
    setBusy(false);
  };
  const share = (level: 'dates' | 'dates_flow') =>
    run(async () => {
      if (!(await requestHealth())) return Alert.alert('No permission', 'Allow TwoGether to read period data in Health Connect to share it.');
      await setLevel({ level });
      const read = await readPeriods(level === 'dates_flow');
      if (read) await upload(read);
      setEmpty(!read?.periods.length);
    });

  if (!healthAvailable) return <Text className="p-5 text-muted">Period sharing reads Health Connect, which is only on Android.</Text>;
  if (mine === undefined) return <View className="flex-1 bg-bg" accessibilityLabel="Loading" />;
  const on = !!mine?.active;
  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-3 px-4 pb-10 pt-3" contentInsetAdjustmentBehavior="automatic">
      <Text className="text-muted">Off unless you turn it on. Your partner sees an estimate of your next period, never in a widget or a notification.</Text>
      <Label>What to share</Label>
      <Group>
        {LEVELS.map(([k, title, sub]) => (
          <Row key={k} title={title} sub={sub} onPress={busy ? undefined : () => share(k)} right={<Text className="text-accent">{on && mine.level === k ? 'Sharing' : ''}</Text>} />
        ))}
      </Group>
      {on && (
        <>
          <Label>Diagnostics</Label>
          <Group>
            <Row title="Records written by" sub={mine.sourceApp ?? 'No app yet'} />
            <Row title="Periods shared" sub={String(mine.periods)} />
          </Group>
          {(empty || mine.periods === 0) && <Text className="text-muted">No period data in Health Connect yet. Check that your tracker writes to Health Connect.</Text>}
          <Button kind="sec" label="Open Health Connect" onPress={openHealth} />
          <Button kind="danger" label="Stop sharing and delete" disabled={busy} onPress={() => run(async () => { await stop(); })} />
        </>
      )}
    </ScrollView>
  );
}
