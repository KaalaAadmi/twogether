// DEV ONLY - delete with convex/dev.ts before release. Rendered behind __DEV__ in pair.tsx and settings.tsx.
import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

function Btn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="min-h-11 items-center justify-center rounded-full border border-dashed border-line px-4">
      <Text className="text-muted">{label}</Text>
    </Pressable>
  );
}

export function DevPanel() {
  const paired = !!useQuery(api.users.me)?.member;
  const dev = {
    pair: useMutation(api.dev.pair),
    reset: useMutation(api.dev.reset),
    at: useMutation(api.dev.partnerAt),
    met: useMutation(api.dev.runMet),
    push: useMutation(api.dev.pushMe),
  };
  const [note, setNote] = useState('');
  const run = (label: string, f: () => Promise<unknown>) => async () => {
    setNote('');
    try {
      const r = (await f()) as { ok?: boolean } | undefined;
      setNote(r?.ok === false ? 'Your phone has not uploaded a location yet. Finish setup, allow Always, move ~100 m.' : `${label}: done`);
    } catch (e) {
      const m = String((e as Error).message ?? e);
      setNote(m.includes('Not enabled') ? 'Run: npx convex env set ALLOW_DEV_PAIR 1' : m.includes('real partner') ? 'You are paired with a real partner.' : `${label} failed`);
    }
  };
  const at = (label: string, offsetM: number) => <Btn key={label} label={label} onPress={run(label, () => dev.at({ offsetM }))} />;
  return (
    <View className="gap-2 rounded-[22px] border border-dashed border-line p-3">
      <Text className="text-[13px] font-semibold text-muted">DEV ONLY - remove before release</Text>
      {!paired ? (
        <Btn label="Pair with a test partner" onPress={run('Pair', dev.pair)} />
      ) : (
        <>
          {at('Partner 50 m away (together)', 50)}
          {at('Partner 2 km away', 2000)}
          {at('Partner 20 km away', 20_000)}
          <Btn label="Run met check now" onPress={run('Met check', dev.met)} />
          <Btn label="Push me: partner nudged" onPress={run('Nudge push', () => dev.push({ kind: 'nudge' }))} />
          <Btn label="Push me: partner got home" onPress={run('Home push', () => dev.push({ kind: 'home' }))} />
          <Btn label="Undo test pairing" onPress={run('Undo', dev.reset)} />
        </>
      )}
      {!!note && <Text accessibilityRole="alert" className="text-[13px] text-muted">{note}</Text>}
    </View>
  );
}
