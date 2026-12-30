import '../../global.css';

import { ClerkProvider, useAuth, useUser } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { api } from '@convex/_generated/api';
import { ConvexReactClient, useConvexAuth, useMutation, useQuery } from 'convex/react';
import { ConvexProviderWithClerk } from 'convex/react-clerk';
import * as Linking from 'expo-linking';
import * as Location from 'expo-location';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, useColorScheme, View } from 'react-native';

import { LockGate } from '@/lib/lock';
import { useSetup } from '@/lib/setup';
import { setKeyRenewer } from '@/lib/device';
import { replayOutbox } from '@/lib/outbox';
import { registerPush } from '@/lib/push';
import { resendLiveTokens, useLiveAccuracy, useLiveActivity } from '@/lib/live';
import { clearWidget, toGlance, useWidgetSync } from '@/lib/widget';
import { stopSharing } from '@/lib/teardown';
import { startHeartbeat } from '@/tasks/heartbeat';
import { applyTracking, sendFreshFix, startTracking } from '@/tasks/location';
import { useShareOnTap } from '@/tasks/refresh';
import { resumeRegions, syncGeofences } from '@/tasks/regions';
import { palette, people, ThemeVars } from '@/lib/theme';

const convex = new ConvexReactClient(process.env.EXPO_PUBLIC_CONVEX_URL!);
const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

// A widget tap opens twogether://post/<id>. While locked or loading that route is closed and the router drops the link, so keep it.
function useOpenPostAfterUnlock(open: boolean) {
  const [waiting, setWaiting] = useState<{ id: string }>(); // an object, so the same post tapped again counts
  const opened = useRef<object>(undefined);
  const openNow = useRef(open);
  useEffect(() => {
    openNow.current = open;
  });
  useEffect(() => {
    const take = (url: string | null) => {
      const id = url?.match(/\/\/post\/(\w+)/)?.[1];
      if (id) setWaiting({ id });
    };
    Linking.getInitialURL().then(take, () => {});
    const sub = Linking.addEventListener('url', (e) => {
      if (!openNow.current) take(e.url);
    });
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!open || !waiting || opened.current === waiting) return;
    opened.current = waiting;
    router.navigate({ pathname: '/post/[id]', params: { id: waiting.id } }); // navigate, so it is not stacked twice
  }, [open, waiting]);
}

function Routes() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : 'skip');
  const ensure = useMutation(api.users.ensure);
  const { user: clerkUser } = useUser();
  const fullName = clerkUser?.fullName ?? undefined;
  const clerkEmail = clerkUser?.primaryEmailAddress?.emailAddress;
  const setupDone = useSetup((x) => x.done);
  const lockOk = useSetup((x) => x.lockOk);
  const ready = !!me?.member && setupDone && lockOk;
  const setToken = useMutation(api.push.setToken);
  const places = useQuery(api.places.mine, ready ? {} : 'skip');
  useShareOnTap();
  const pair = useQuery(api.locations.pair, ready ? {} : 'skip');
  useWidgetSync(pair?.partner && pair.distanceM != null ? toGlance({ name: pair.nickname ?? me?.partner?.name ?? 'Your partner', distanceM: pair.distanceM, at: pair.partner.recordedAt, place: pair.partner.placeName }) : null);
  const live = useQuery(api.live.status, ready ? {} : 'skip');
  const setLiveTokens = useMutation(api.live.setTokens);
  useLiveAccuracy(!!live?.mine);
  useLiveActivity(ready ? (live === undefined ? undefined : (live?.theirs ?? null)) : undefined, pair?.nickname ?? me?.partner?.name ?? 'Your partner', setLiveTokens, ready);

  // While this phone may register itself, a key the server rejects is replaced (src/lib/rekey.ts).
  const register = useMutation(api.devices.register);
  useEffect(() => {
    if (!ready) return;
    setKeyRenewer(async () => {
      const key = await register({ platform: Platform.OS === 'ios' ? 'ios' : 'android' });
      registerPush(setToken).catch(() => {}); // the new device row has no push token yet
      resendLiveTokens(); // nor the Live Activity tokens
      return key;
    });
    return () => setKeyRenewer(null);
  }, [ready, register, setToken]);

  // Idempotent. Restarts tracking after a reinstall-less relaunch; permission loss just throws and is ignored.
  useEffect(() => {
    if (!ready) return;
    startTracking().catch(() => {});
    startHeartbeat().catch(() => {});
    registerPush(setToken).catch(() => {});
    replayOutbox(convex).catch(() => {});
  }, [ready, setToken]);

  // At launch and on every return to the app: permissions may have changed in Settings, and someone holding the phone
  // is a cheap moment to get a fix. Face ID and permission dialogs also count as a return, so only one fix runs at a time.
  useEffect(() => {
    if (!ready) return;
    let fixing = false;
    const wake = async () => {
      // Never skipped: both are serialised, and "Always" may have been granted while the last fix was still running.
      if ((await Location.getBackgroundPermissionsAsync()).granted) await Promise.allSettled([applyTracking(), resumeRegions()]);
      if (fixing || !(await Location.getForegroundPermissionsAsync()).granted) return;
      fixing = true;
      await sendFreshFix('foreground').finally(() => (fixing = false));
    };
    const run = () => void wake().catch(() => {});
    run();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && run());
    return () => sub.remove();
  }, [ready]);

  // The partner may have unpaired from their phone: stop reporting from this one too.
  const unpaired = !!me && !me.member;
  useEffect(() => {
    if (!unpaired) return;
    stopSharing();
    clearWidget().catch(() => {}); // nothing of theirs stays on the home screen
  }, [unpaired]);

  useOpenPostAfterUnlock(isAuthenticated && !!me?.member && setupDone && lockOk);

  // Keeps the watched regions equal to my saved places.
  useEffect(() => {
    if (places) syncGeofences(places).catch(() => {});
  }, [places]);

  // First sign-in: create our users row, then `me` re-runs on its own.
  useEffect(() => {
    if (isAuthenticated && me === null) ensure({ name: fullName, email: clerkEmail }).catch(() => {});
  }, [isAuthenticated, me, ensure, fullName, clerkEmail]);

  // Rows made before the name was sent are called "Me"; fix them (and follow later renames in Clerk).
  const stored = me?.user.name;
  const storedEmail = me?.user.email;
  useEffect(() => {
    if (stored === undefined || !(fullName || clerkEmail)) return;
    if ((fullName && stored !== fullName) || (clerkEmail && storedEmail !== clerkEmail)) ensure({ name: fullName, email: clerkEmail }).catch(() => {});
  }, [fullName, clerkEmail, stored, storedEmail, ensure]);

  if (isLoading || (isAuthenticated && !me)) {
    return (
      <View className="flex-1 items-center justify-center bg-bg">
        <ActivityIndicator accessibilityLabel="Loading" />
      </View>
    );
  }

  const paired = !!me?.member;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        // Mockup .nav: back chevron in the blue accent, centred 17px/650 title, no hairline.
        headerBackButtonDisplayMode: 'minimal', // icon only, no "Back" text
        headerTintColor: people.him,
        headerShadowVisible: false,
        headerTitleStyle: { fontSize: 17, fontWeight: '600' },
      }}
    >
      <Stack.Protected guard={!isAuthenticated}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={isAuthenticated && !lockOk}>
        <Stack.Screen name="applock" />
      </Stack.Protected>
      <Stack.Protected guard={isAuthenticated && lockOk && !paired}>
        <Stack.Screen name="pair" />
      </Stack.Protected>
      <Stack.Protected guard={isAuthenticated && lockOk && paired && !setupDone}>
        <Stack.Screen name="setup" />
      </Stack.Protected>
      <Stack.Protected guard={isAuthenticated && lockOk && paired && setupDone}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="settings" options={{ headerShown: true, title: 'Settings' }} />
        <Stack.Screen name="note/[id]" options={{ headerShown: true, title: '' }} />
        <Stack.Screen name="goal/[id]" options={{ headerShown: true, title: '' }} />
        <Stack.Screen name="goal/new" options={{ headerShown: true, title: 'New goal' }} />
        <Stack.Screen name="event/[id]" options={{ headerShown: true, title: '' }} />
        <Stack.Screen name="event/new" options={{ headerShown: true, title: 'Event' }} />
        <Stack.Screen name="background" options={{ headerShown: true, title: 'Background health' }} />
        <Stack.Screen name="met" options={{ headerShown: true, title: 'Time together' }} />
        <Stack.Screen name="milestones" options={{ headerShown: true, title: 'Milestones' }} />
        <Stack.Screen name="naughty" options={{ animation: 'fade' }} />
        <Stack.Screen name="moment/new" options={{ headerShown: true, title: 'New moment' }} />
        <Stack.Screen name="moment/[id]" options={{ headerShown: true, title: '' }} />
        <Stack.Screen name="post/new" options={{ headerShown: true, title: 'For their widget' }} />
        <Stack.Screen name="post/[id]" options={{ headerShown: true, title: '' }} />
        <Stack.Screen name="cycle" options={{ headerShown: true, title: 'Period sharing' }} />
        <Stack.Screen name="unpair" options={{ headerShown: true, title: 'Unpair' }} />
        <Stack.Screen name="places" options={{ headerShown: true, title: 'My places' }} />
        <Stack.Screen name="partner" options={{ headerShown: true, title: '' }} />
        <Stack.Screen name="nickname" options={{ headerShown: true, title: 'Nickname' }} />
        <Stack.Screen name="notifications" options={{ headerShown: true, title: 'Notifications' }} />
        <Stack.Screen name="lock-settings" options={{ headerShown: true, title: 'App lock' }} />
        <Stack.Screen name="activity" options={{ headerShown: true, title: 'Activity' }} />
        <Stack.Screen name="tip" options={{ headerShown: true, title: 'Tip of the day' }} />
        <Stack.Screen name="together" options={{ headerShown: true, title: 'Together' }} />
        <Stack.Screen name="challenges" options={{ headerShown: true, title: 'Challenges' }} />
        <Stack.Screen name="quiz" options={{ headerShown: true, title: 'Quiz' }} />
        <Stack.Screen name="question-new" options={{ headerShown: true, title: 'New question' }} />
        <Stack.Screen name="memories" options={{ headerShown: true, title: 'Memories' }} />
        <Stack.Screen name="memory/[id]" options={{ headerShown: true, title: '' }} />
        <Stack.Screen name="stories" options={{ headerShown: true, title: 'Bedtime stories' }} />
        <Stack.Screen name="story/[id]" />
        <Stack.Screen name="story/record" options={{ headerShown: true, title: 'Record this story' }} />
      </Stack.Protected>
      {/* Also opened from first run, so these only need a pairing, not a finished setup. */}
      <Stack.Protected guard={isAuthenticated && lockOk && paired}>
        <Stack.Screen name="calendar-pick" options={{ headerShown: true, title: 'Shared calendar' }} />
        <Stack.Screen name="milestone/edit" options={{ headerShown: true, title: 'Milestone' }} />
        <Stack.Screen name="place/add" options={{ presentation: 'fullScreenModal' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';
  const p = palette[dark ? 'dark' : 'light'];
  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{ ...base, colors: { ...base.colors, background: p.bg, card: p.bg, text: p.ink, border: p.line, primary: p.accent } }}
    >
      <ThemeVars>
        <StatusBar style="auto" />
        <LockGate>
          <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
            <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
              <Routes />
            </ConvexProviderWithClerk>
          </ClerkProvider>
        </LockGate>
      </ThemeVars>
    </ThemeProvider>
  );
}
