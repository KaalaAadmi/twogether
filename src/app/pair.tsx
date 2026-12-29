import { useAuth } from '@clerk/expo';
import { api } from '@convex/_generated/api';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { Pressable, Share, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { DevPanel } from '@/components/DevPanel';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { Banner, Button, Chev, CodeBoxes, FirstRun, H1, Sub } from '@/components/ui';
import { useNow } from '@/lib/now';
import { useSetup } from '@/lib/setup';
import { people } from '@/lib/theme';

type View_ = 'choose' | 'gen' | 'enter';

function Choice({ icon, tint, bg, title, sub, onPress }: { icon: 'plus' | 'key'; tint: string; bg: string; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`} onPress={onPress} className="flex-row items-center gap-3 rounded-[22px] border border-line bg-surf p-4 active:scale-[0.98]">
      <View className="size-11 items-center justify-center rounded-[14px]" style={{ backgroundColor: bg }}><Icon name={icon} size={22} color={tint} /></View>
      <View className="flex-1"><Text className="text-[15px] font-bold text-ink">{title}</Text><Text className="text-[13px] text-muted">{sub}</Text></View>
      <Chev />
    </Pressable>
  );
}

const left = (ms: number) => {
  const m = Math.max(0, Math.floor(ms / 60_000));
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
};

export default function Pair() {
  const invite = useQuery(api.pairing.myInvite);
  const create = useMutation(api.pairing.createInvite);
  const redeem = useMutation(api.pairing.redeemInvite);
  const { signOut } = useAuth();
  const resetSetup = useSetup((x) => x.reset);
  const now = useNow(30_000);
  const [toast, toastNode] = useToast();
  const [view, setView] = useState<View_>('choose');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [wrong, setWrong] = useState<number | null>(null); // attempts left after a wrong code; null = none yet
  const [busy, setBusy] = useState(false);
  const pop = useSharedValue(1);
  const shake = useSharedValue(0);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const go = (v: View_) => { setMsg(''); setWrong(null); setCode(''); setView(v); };
  const make = () => {
    setBusy(true);
    create().then(() => go('gen')).catch(() => setMsg('Could not create a code. Try again.')).finally(() => setBusy(false));
  };
  const copy = async (c: string) => {
    await Clipboard.setStringAsync(c);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    pop.set(withSequence(withTiming(0.94, { duration: 90 }), withSpring(1, { damping: 8, stiffness: 220 })));
    toast('Code copied');
  };
  const join = async () => {
    setMsg('');
    setBusy(true);
    try {
      const r = await redeem({ code });
      if (r.ok) return; // the layout moves on once the pairing exists
      if (r.reason === 'locked') setMsg('Too many tries. Wait an hour and try again.');
      else {
        setWrong(r.left);
        shake.set(withSequence(withTiming(-8, { duration: 80 }), withTiming(7, { duration: 100 }), withTiming(-5, { duration: 100 }), withTiming(3, { duration: 100 }), withTiming(0, { duration: 80 })));
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    } catch {
      setMsg('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (view === 'gen') {
    return (
      <FirstRun n={2} onBack={() => go('choose')} footer={<>{__DEV__ && <DevPanel />}</>}>
        <View className="mt-4 gap-2"><H1>Your code</H1><Sub>Send this to your partner. It works once and expires in 24 hours.</Sub></View>
        {invite ? (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel={`Code ${invite.code.split('').join(' ')}. Tap to copy`} onPress={() => copy(invite.code)} className="mt-6">
              <Animated.View style={popStyle}><CodeBoxes value={invite.code} label="Your code" /></Animated.View>
            </Pressable>
            <View className="mt-4 flex-row gap-2">
              <Button sm kind="soft" label="Copy" icon={<Icon name="copy" size={19} color="ink" />} onPress={() => copy(invite.code)} />
              <Button sm kind="soft" label="Share" icon={<Icon name="share" size={19} color="ink" />} onPress={() => Share.share({ message: `Join me on TwoGether. Code: ${invite.code}` }).catch(() => toast('Could not open share'))} />
            </View>
            <View className="mt-6 flex-row items-center gap-3 rounded-[22px] bg-soft p-4">
              <View className="size-2.5 rounded-full bg-fresh" />
              <View className="flex-1"><Text className="font-bold text-ink">Waiting for your partner…</Text><Text className="text-[13px] text-muted">Expires in {left(invite.expiresAt - now)}</Text></View>
            </View>
          </>
        ) : (
          <View className="mt-6"><Button label="Create a new code" onPress={make} disabled={busy} /></View>
        )}
        {!!msg && <View className="mt-4"><Banner kind="bad">{msg}</Banner></View>}
        {toastNode}
      </FirstRun>
    );
  }

  if (view === 'enter') {
    const err = wrong !== null;
    return (
      <FirstRun n={2} onBack={() => go('choose')} footer={<Button label={busy ? 'Pairing…' : 'Pair'} onPress={join} disabled={code.length !== 6 || busy} />}>
        <View className="mt-4 gap-2"><H1>Enter their code</H1><Sub>6 characters, from the person who is setting this up.</Sub></View>
        <Animated.View style={shakeStyle} className="mt-6"><CodeBoxes value={code} onChange={(t) => { setCode(t); setWrong(null); }} error={err} label="Partner’s code" /></Animated.View>
        {err && <Text accessibilityRole="alert" className="mt-3 text-center text-[13px] font-semibold text-alert">That code isn’t right. {wrong} {wrong === 1 ? 'attempt' : 'attempts'} left this hour.</Text>}
        {(err || !!msg) && (
          <View className="mt-6 gap-2">
            {!!msg && <Banner kind="bad">{msg}</Banner>}
            <Banner kind="bad">After 5 wrong attempts you’ll have to wait an hour.</Banner>
            <Banner kind="warn">Codes expire after 24 hours. Ask for a new one if yours is old.</Banner>
          </View>
        )}
      </FirstRun>
    );
  }

  return (
    <FirstRun
      n={2}
      footer={
        <>
          {__DEV__ && <DevPanel />}
          <Button kind="ghost" label="Sign out" onPress={() => signOut().then(resetSetup).catch(() => setMsg('Could not sign out.'))} />
        </>
      }
    >
      <View className="mt-4 gap-2"><H1>Connect with your person</H1><Sub>TwoGether is for one couple. Pairing is single-use and can’t be repeated once you’re connected.</Sub></View>
      <View className="mt-6 gap-3">
        <Choice icon="plus" tint={people.him} bg="#E7EBFC" title="Create a code" sub="Share a 6-character code" onPress={make} />
        <Choice icon="key" tint={people.her} bg="#FBE4E8" title="I have a code" sub="Enter the one they sent" onPress={() => go('enter')} />
      </View>
      {!!msg && <View className="mt-4"><Banner kind="bad">{msg}</Banner></View>}
    </FirstRun>
  );
}
