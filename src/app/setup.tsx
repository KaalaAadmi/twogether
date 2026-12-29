import { api } from '@convex/_generated/api';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useMutation, useQuery } from 'convex/react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, Linking, Platform, Switch, Text, TextInput, View } from 'react-native';

import { BackgroundHealth } from '@/components/BackgroundHealth';
import { Icon } from '@/components/Icon';
import { Avatar, Banner, Button, Chev, FaceGlyph, FirstRun, Group, H1, Label, Row, Sub } from '@/components/ui';
import { COLORS, colorName } from '@/lib/calendar';
import { setUploadKey } from '@/lib/device';
import type { GlyphName } from '@/lib/glyphs';
import { useSetup } from '@/lib/setup';
import { startTracking } from '@/tasks/location';

type Step = 'paired' | 'nick' | 'notif' | 'loc' | 'bg' | 'battery' | 'places' | 'milestones' | 'calendar';
const android = Platform.OS === 'android';
// Mockup order. Back goes one step; iPhone has no battery step, Android has no "Always" screen.
const BACK: Partial<Record<Step, Step>> = {
  nick: 'paired', notif: 'nick', loc: 'notif', bg: 'loc', battery: 'bg', places: android ? 'battery' : 'bg', milestones: 'places', calendar: 'milestones',
};
const DEFAULT_COLOR = '9'; // Blueberry, as in the mockup
const NEEDS_ALWAYS = `Choose “${android ? 'Allow all the time' : 'Always'}” so your location updates with the app closed.`;

function Perm({ icon, title, body, items, cta, onAllow, onSkip, msg }: {
  icon: GlyphName; title: string; body: string; items: [GlyphName, string][]; cta: string; onAllow: () => void; onSkip: () => void; msg: string;
}) {
  return (
    <>
      <View className="mt-6 items-center"><FaceGlyph name={icon} size={104} icon={44} /></View>
      <View className="mt-6 gap-2"><H1>{title}</H1><Sub center>{body}</Sub></View>
      <View className="mt-6 rounded-[22px] bg-soft p-4">
        {items.map(([i, t]) => (
          <View key={t} className="flex-row items-center gap-3 py-[5px]"><Icon name={i} size={18} color="ink" /><Text className="flex-1 text-[14px] text-ink">{t}</Text></View>
        ))}
      </View>
      {!!msg && <View className="mt-4"><Banner kind="warn">{msg}</Banner></View>}
      <View className="flex-1" />
      <View className="gap-1 pt-6"><Button label={cta} onPress={onAllow} /><Button kind="ghost" label="Not now" onPress={onSkip} /></View>
    </>
  );
}

export default function Setup() {
  const me = useQuery(api.users.me);
  const places = useQuery(api.places.mine);
  const ms = useQuery(api.milestones.list);
  const setNickname = useMutation(api.pairing.setNickname);
  const setRealName = useMutation(api.pairing.setRealName);
  const setColor = useMutation(api.calendar.setColor);
  const register = useMutation(api.devices.register);
  const finish = useSetup((x) => x.finish);
  // ponytail: a relaunch mid-way restarts from the top (all steps are idempotent); persist the step if that gets annoying.
  const [step, setStep] = useState<Step>('paired');
  const [name, setName] = useState(me?.member?.partnerNickname ?? '');
  const [real, setReal] = useState(me?.member?.realNameInNotifications ?? false);
  const [color, setPicked] = useState(me?.member?.defaultColorId ?? DEFAULT_COLOR);
  const [focus, setFocus] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const go = (s: Step) => { setMsg(''); setStep(s); };
  const partner = me?.partner?.name ?? 'your partner';
  const mine = me?.user.name ?? 'You';
  const letter = (s: string) => [...s][0]?.toUpperCase() ?? '?';
  const n = [...name.trim()].length;

  const saveName = async () => {
    setBusy(true);
    setMsg('');
    try {
      await setNickname({ nickname: name });
      await setRealName({ on: real });
      await setColor({ colorId: color });
      go('notif');
    } catch {
      setMsg('Use 1 to 20 characters, and check your connection.');
    } finally {
      setBusy(false);
    }
  };

  const askNotifications = async () => {
    try { await Notifications.requestPermissionsAsync(); } catch { /* the user can still turn it on in Settings */ }
    go('loc');
  };
  const askLocation = async () => {
    try {
      const fg = await Location.requestForegroundPermissionsAsync();
      if (!fg.granted) return setMsg(`Location is needed so ${partner} can see where you are. Allow it in Settings.`);
      if (android) return go('bg'); // Android explains "Allow all the time" before sending you to Settings
      // iOS: ask for "Always" straight away. "Allow Once" or "While Using" lands on the explanation.
      const bg = await Location.requestBackgroundPermissionsAsync();
      if (bg.granted) return leaveBackground(true);
      go('bg');
      setMsg(NEEDS_ALWAYS);
    } catch {
      setMsg('Something went wrong. Try again.');
    }
  };
  // Registers this phone's upload key whether or not "Always" was granted; tracking starts as soon as it is.
  const leaving = useRef(false); // the permission answer and the return from Settings can both arrive
  const leaveBackground = async (granted: boolean) => {
    if (leaving.current) return;
    leaving.current = true;
    try {
      await setUploadKey(await register({ platform: android ? 'android' : 'ios' })); // shown once; losing it just means registering again
      if (granted) await startTracking();
    } catch {
      return setMsg('Could not finish setting up this phone. Check your connection and try again.');
    } finally {
      leaving.current = false;
    }
    go(android ? 'battery' : 'places');
  };
  const askBackground = async () => {
    try {
      const bg = await Location.requestBackgroundPermissionsAsync();
      if (bg.granted) return leaveBackground(true);
      setMsg(NEEDS_ALWAYS);
      await Linking.openSettings();
    } catch {
      setMsg('Something went wrong. Try again.');
    }
  };

  // Back from Settings with the permission granted: move on without another tap.
  const recheck = useEffectEvent(async () => {
    if ((await Location.getBackgroundPermissionsAsync()).granted) await leaveBackground(true);
  });
  useEffect(() => {
    if (step !== 'bg') return;
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void recheck().catch(() => {}));
    return () => sub.remove();
  }, [step]);

  const back = BACK[step];
  const footer: Record<Step, React.ReactNode> = {
    paired: <Button label="Continue" onPress={() => go('nick')} />,
    nick: <Button label={busy ? 'Saving…' : 'Continue'} onPress={saveName} disabled={n < 1 || busy} />,
    notif: null,
    loc: null,
    bg: null,
    battery: <Button label="Continue" onPress={() => go('places')} />,
    places: <Button label="Continue" onPress={() => go('milestones')} />,
    milestones: (
      <>
        <Button label="Continue" onPress={() => go('calendar')} />
        <Button kind="ghost" label="Skip for now" onPress={() => go('calendar')} />
      </>
    ),
    calendar: me?.couple?.calendarId ? (
      <Button label="Go to Home" onPress={finish} />
    ) : (
      <>
        <Button kind="sec" label="Connect Google Calendar" icon={<Icon name="g" size={20} color="ink" />} onPress={() => router.push('/calendar-pick')} />
        <Button kind="ghost" label="Later" onPress={finish} />
      </>
    ),
  };
  const bar: Record<Step, number | undefined> = { paired: undefined, nick: 3, notif: 4, loc: 4, bg: 4, battery: 5, places: 6, milestones: 7, calendar: 8 };

  const place = (kind: 'Home' | 'Work' | 'Gym', icon: GlyphName) => {
    const p = places?.find((x) => (kind === 'Home' ? x.isHome : x.name === kind));
    const add = () => router.push({ pathname: '/place/add', params: { kind } });
    return p
      ? <Row key={kind} icon={kind === 'Home' ? 'home' : icon} tint={kind === 'Home' ? '#17784a' : undefined} tintBg={kind === 'Home' ? '#DDF1E5' : undefined} title={p.name} sub={`${p.radiusM} m`} right={<Icon name="check" size={20} color="#2FA866" width={2.6} />} onPress={add} label={`${p.name}, ${p.radiusM} metres. Tap to add another`} />
      : <Row key={kind} icon={kind === 'Home' ? 'home' : icon} title={kind} sub="Add a place" right={<Icon name="plus" size={18} color="ink" />} onPress={add} label={`Add ${kind}`} />;
  };
  const mile = (kind: 'met' | 'first_date' | 'together_since', icon: GlyphName, title: string) => {
    const m = ms?.milestones.find((x) => x.kind === kind);
    const date = m && new Date(`${m.date}T12:00:00`).toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric' });
    return (
      <Row key={kind} icon={icon} tint="#E2546B" title={title} sub={date ? undefined : 'Add date'} right={date ? <><Text className="text-[14px] text-muted">{date}</Text><Chev /></> : <Icon name="plus" size={18} color="ink" />}
        onPress={() => router.push(m ? { pathname: '/milestone/edit', params: { id: m._id } } : { pathname: '/milestone/edit', params: { kind } })} label={date ? `${title}, ${date}` : `Add date for ${title}`} />
    );
  };

  return (
    <FirstRun n={bar[step]} onBack={back && (() => go(back))} footer={footer[step]}>
      {step === 'paired' && (
        <View className="flex-1 items-center justify-center gap-2.5">
          <View className="mb-3.5 flex-row"><Avatar who="him" size={84} letter={letter(mine)} /><View className="-ml-[18px]"><Avatar who="her" size={84} letter={letter(partner)} /></View></View>
          <Text accessibilityRole="header" className="font-serif text-[32px] font-semibold tracking-tight text-ink">You’re paired</Text>
          <Text className="text-[15px] text-muted">{mine.split(' ')[0]} + {partner.split(' ')[0]}. Just the two of you.</Text>
        </View>
      )}

      {step === 'nick' && (
        <>
          <View className="mt-4 gap-2"><H1>What do you call {partner.split(' ')[0]}?</H1><Sub>Used in screens, widgets and notifications.</Sub></View>
          <View className={`mt-4 h-[52px] flex-row items-center gap-2 rounded-[14px] border-[1.5px] bg-surf px-3.5 ${focus ? 'border-ink' : 'border-line'}`}>
            <TextInput accessibilityLabel="Nickname for your partner" value={name} onChangeText={setName} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} maxLength={20} autoCorrect={false} placeholder="Bella 🌸" placeholderTextColor="#7B7078" className="flex-1 text-base text-ink" />
            <Text className="font-mono text-[13px] text-muted">{n}/20</Text>
          </View>
          <View className="mt-4">
            <Group>
              <Row icon="bell" title="Use real name in notifications" sub="Off shows the nickname on lock screens" right={<Switch accessibilityLabel="Use real name in notifications" className="self-center" value={real} onValueChange={setReal} />} />
            </Group>
          </View>
          <Label>Your event colour</Label>
          <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-x-[10px] gap-y-[10px]">
            {COLORS.map(([id, label, hex]) => (
              <View key={id} style={{ width: '14.6%' }}>
                <View accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ selected: color === id }} onTouchEnd={() => setPicked(id)} className="aspect-square items-center justify-center rounded-full" style={{ backgroundColor: hex, ...(color === id && { borderWidth: 3, borderColor: '#FAF6F1', boxShadow: '0 0 0 2px #221D24' }) }}>
                  {color === id && <Icon name="check" size={16} color="#fff" width={3} />}
                </View>
              </View>
            ))}
          </View>
          <Text className="mt-2 text-[13px] text-muted">{colorName(color)}. Google’s 11 colours only, so it shows in Google Calendar too.</Text>
          {!!msg && <View className="mt-3"><Banner kind="bad">{msg}</Banner></View>}
        </>
      )}

      {step === 'notif' && <Perm icon="bell" title="Stay in the loop" body="Arrive and leave alerts, nudges and outfit checks arrive as notifications." items={[['pin', 'Arrived · left'], ['heart', 'Nudges'], ['shirt', 'Outfit checks']]} cta="Allow notifications" onAllow={askNotifications} onSkip={() => go('loc')} msg={msg} />}
      {step === 'loc' && <Perm icon="pin" title="Share where you are" body="TwoGether shows your partner’s pin and your distance to each other." items={[['eye', 'Only your partner sees it'], ['clock', 'Always shows how old it is'], ['trash', 'Raw points deleted after 48 h']]} cta="Allow location" onAllow={askLocation} onSkip={() => go('bg')} msg={msg} />}
      {step === 'bg' && (android
        ? <Perm icon="pin" title="Allow all the time" body={`On Samsung, choose “Allow all the time”. A small notification will show your distance to ${partner.split(' ')[0]}.`} items={[['bell', 'Ongoing notification: 3.2 km · 2 min ago'], ['batt', 'Next: two battery settings that matter']]} cta="Continue to permission" onAllow={askBackground} onSkip={() => leaveBackground(false)} msg={msg} />
        : <Perm icon="nav" title="Keep it fresh in the background" body="Choose “Always” so your partner’s view stays current when the app is closed." items={[['batt', 'Balanced accuracy to save battery'], ['pin', 'Arrive and leave alerts work app-closed'], ['stop', 'Turn it off any time in Settings']]} cta="Open Settings" onAllow={askBackground} onSkip={() => leaveBackground(false)} msg={msg} />)}

      {step === 'battery' && (
        <>
          <View className="mt-4 gap-2"><H1>Keep TwoGether alive</H1><Sub>Samsung stops background apps to save power. Two settings stop that.</Sub></View>
          <View className="mt-4"><BackgroundHealth /></View>
        </>
      )}

      {step === 'places' && (
        <>
          <View className="mt-4 gap-2"><H1>Your places</H1><Sub>Your partner gets a note when you arrive or leave. Only you edit yours.</Sub></View>
          <View className="mt-4"><Group>{[place('Home', 'home'), place('Work', 'tag'), place('Gym', 'zap')]}</Group></View>
          <View className="mt-3"><Banner kind="info">Only places you save here trigger alerts. You can add more later.</Banner></View>
        </>
      )}

      {step === 'milestones' && (
        <>
          <View className="mt-4 gap-2"><H1>Your milestones</H1><Sub>Optional. Add dates you want to count up from or down to.</Sub></View>
          <View className="mt-4"><Group>{[mile('met', 'heart', 'The day we met'), mile('first_date', 'couple', 'First date'), mile('together_since', 'cake', 'Together since')]}</Group></View>
          <View className="mt-3"><Banner kind="info">Birthdays and anniversaries repeat every year.</Banner></View>
        </>
      )}

      {step === 'calendar' && (
        <>
          <View className="mt-6 items-center"><FaceGlyph name="cal" size={104} icon={44} /></View>
          <View className="mt-6 gap-2"><H1>Plan together</H1><Sub center>Events live in Google Calendar, on one shared calendar you both can use.</Sub></View>
          <View className="mt-4">
            {me?.couple?.calendarId
              ? <Banner kind="ok">Connected. You’re all set.</Banner>
              : <Banner kind="warn">Google will say “Google hasn’t verified this app”. That’s expected. Tap Advanced, then Continue.</Banner>}
          </View>
        </>
      )}
    </FirstRun>
  );
}
