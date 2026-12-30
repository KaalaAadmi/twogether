import { useAuth } from '@clerk/expo';
import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { router } from 'expo-router';
import { Alert, Linking, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';

import { DevPanel } from '@/components/DevPanel';
import { Avatar, Card, Chev, Group, Label, Row } from '@/components/ui';
import { clearWidget } from '@/lib/widget';
import { useNow } from '@/lib/now';
import { useSetup } from '@/lib/setup';
import { stopSharing } from '@/lib/teardown';
import { useLock } from '@/lib/lock';
import { useAppearance, type AppearanceMode } from '@/lib/theme';

const GRACE = { 0: 'Immediately', 30: 'After 30 seconds', 60: 'After 1 minute' } as const;
const MODES: [AppearanceMode, string][] = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];

// The worker on the home box checks in at least every 2 minutes; 5 minutes of silence means it's off.
function boxState(lastSeenAt: number | null, now: number) {
  if (!lastSeenAt) return 'Never connected';
  if (now - lastSeenAt < 5 * 60_000) return 'Online';
  return `Offline since ${new Date(lastSeenAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
}

// Mockup `settings`: profile card, then grouped rows. Rows for features that aren't built yet are left out, not stubbed.
export default function Settings() {
  const me = useQuery(api.users.me);
  const places = useQuery(api.places.mine);
  const box = useQuery(api.ai.status);
  const now = useNow();
  const pushOk = useQuery(api.push.registered, { platform: Platform.OS === 'ios' ? 'ios' : 'android' });
  const setReal = useMutation(api.pairing.setRealName);
  const { mode, set } = useAppearance();
  const grace = useLock((s) => s.grace);
  const { signOut } = useAuth();
  const resetSetup = useSetup((x) => x.reset); // signing back in then walks through first run again
  const go = (p: Parameters<typeof router.push>[0]) => () => router.push(p);
  const confirmSignOut = () =>
    Alert.alert('Sign out?', 'Your data stays safe. Sign in again to get back to it.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => signOut().then(resetSetup).then(stopSharing).then(clearWidget).catch(() => Alert.alert("Couldn't sign out", 'Check your connection and try again.')) },
    ]);
  const nick = me?.member?.partnerNickname ?? me?.partner?.name ?? 'Not set';
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" className="bg-bg" contentContainerClassName="px-4 pb-10">
      <Card className="mt-2 flex-row items-center gap-3">
        <Avatar who="him" size={52} letter={[...(me?.user.name ?? 'A')][0].toUpperCase()} />
        <View className="flex-1 justify-center">
          <Text className="font-bold text-ink">{me?.user.name}</Text>
          {!!me?.user.email && <Text className="text-[13px] text-muted">{me.user.email}</Text>}
        </View>
      </Card>

      <Label>Partner</Label>
      <Group>
        <Row icon="heart" title="Nickname" sub={nick} right={<Chev />} onPress={go('/nickname')} />
        <Row icon="bell" title="Real name in notifications" sub={me?.member?.realNameInNotifications ? 'On' : 'Off'}
          right={<Switch accessibilityLabel="Real name in notifications" className="self-center" value={!!me?.member?.realNameInNotifications} onValueChange={(on) => void setReal({ on }).catch(() => {})} />} />
      </Group>

      <Label>Together</Label>
      <Group>
        <Row icon="heart" title="Challenges, quizzes & more" right={<Chev />} onPress={go('/together')} />
      </Group>

      <Label>Privacy &amp; alerts</Label>
      <Group>
        <Row icon="lock" title="App lock" sub={GRACE[grace]} right={<Chev />} onPress={go('/lock-settings')} />
        {pushOk === false && <Row icon="warn" title="Push notifications not set up on this phone" sub="Nudges, alerts and Update can’t arrive. Allow notifications, then restart TwoGether." onPress={() => Linking.openSettings()} />}
        <Row icon="bell" title="Notifications" sub="By type" right={<Chev />} onPress={go('/notifications')} />
        <Row icon="pin" title="My places" sub={places ? `${places.length} saved` : undefined} right={<Chev />} onPress={go('/places')} />
      </Group>

      <Label>Connections</Label>
      <Group>
        {Platform.OS === 'android' && <Row icon="drop" title="Period sharing" sub="From Health Connect · off unless you turn it on" right={<Chev />} onPress={go('/cycle')} />}
        <Row icon="cal" title="Google Calendar" sub={me?.couple?.calendarName ?? 'Not chosen'} right={<Chev />} onPress={go('/calendar-pick')} />
        {box && <Row icon="spark" title="AI box" sub={boxState(box.lastSeenAt, now)} />}
        <Row icon="batt" title="Battery & background" sub="Health check" right={<Chev />} onPress={go('/background')} />
      </Group>

      <Label>Appearance</Label>
      <View accessibilityRole="radiogroup" className="flex-row rounded-2xl bg-soft p-[3px]">
        {MODES.map(([v, label]) => (
          <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: v === mode }} onPress={() => set(v)} className={`min-h-11 flex-1 items-center justify-center rounded-xl border ${v === mode ? 'border-line bg-surf' : 'border-transparent'}`}>
            <Text className={v === mode ? 'font-semibold text-ink' : 'text-muted'}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <Label>Account</Label>
      <Group>
        <Row icon="logout" title="Sign out" onPress={confirmSignOut} />
        <Row icon="trash" tint="#C73B3B" danger title="Unpair" sub="Archive shared data" right={<Chev />} onPress={go('/unpair')} />
      </Group>

      {__DEV__ && <View className="mt-4"><DevPanel /></View>}
    </ScrollView>
  );
}
