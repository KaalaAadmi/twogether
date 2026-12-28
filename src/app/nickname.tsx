import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Switch, Text, TextInput, View } from 'react-native';

import { Banner, Button, Group, Label, Row, Sub } from '@/components/ui';
import { msg } from '@/lib/error';

// Mockup `settings-nick`: 20 characters, emoji allowed (counted as code points, same as the server).
export default function Nickname() {
  const me = useQuery(api.users.me);
  const setNickname = useMutation(api.pairing.setNickname);
  const setReal = useMutation(api.pairing.setRealName);
  const [text, setText] = useState<string>();
  const [err, setErr] = useState('');
  if (!me?.member) return <View className="flex-1 bg-bg" />;
  const val = text ?? me.member.partnerNickname ?? me.partner?.name ?? '';
  const n = [...val.trim()].length;
  const shown = n ? val.trim() : me.partner?.name ?? 'Partner';
  const save = () => setNickname({ nickname: val }).then(() => router.back(), (e) => setErr(msg(e)));
  return (
    <ScrollView className="bg-bg" contentContainerClassName="px-4 pb-10 pt-2" keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
      <Sub>What do you call them?</Sub>
      <View className="mt-2 h-[52px] flex-row items-center rounded-2xl border-[1.5px] border-ink bg-surf px-4">
        <TextInput accessibilityLabel="Nickname" autoFocus value={val} onChangeText={(t) => { setText(t); setErr(''); }} maxLength={40} className="flex-1 text-base text-ink" />
        <Text className={`font-mono text-[13px] ${n > 20 ? 'text-alert' : 'text-muted'}`}>{n}/20</Text>
      </View>
      {!!err && <View className="mt-2"><Banner kind="bad">{err}</Banner></View>}
      <Label>Preview</Label>
      <View className="mb-3 rounded-[18px] bg-[#2a2040] p-3.5">
        <View className="flex-row items-center gap-3 rounded-[18px] bg-white/10 p-3">
          <View className="size-8 items-center justify-center rounded-lg bg-white"><Text className="text-xs font-bold text-[#221D24]">TG</Text></View>
          <View className="flex-1"><Text className="font-bold text-white">{shown} got home</Text><Text className="text-xs text-white/60">3 min ago</Text></View>
        </View>
      </View>
      <Group>
        <Row icon="bell" title="Use real name in notifications" sub={`Shows “${me.partner?.name ?? 'their name'}” instead`}
          right={<Switch accessibilityLabel="Use real name in notifications" className="self-center" value={me.member.realNameInNotifications} onValueChange={(on) => void setReal({ on }).catch(() => {})} />} />
      </Group>
      <View className="mt-6"><Button label="Save" disabled={n < 1 || n > 20} onPress={save} /></View>
    </ScrollView>
  );
}
