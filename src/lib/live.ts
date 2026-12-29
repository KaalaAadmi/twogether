import KV from 'expo-sqlite/kv-store';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { setLiveAccuracy } from '@/tasks/location';

type Session = { mode: 'timed' | 'onMyWay'; endsAt: number | null; dest: string | null; destLat: number | null; destLng: number | null; distanceM: number | null; etaMin: number | null; startM: number | null };
export type LiveStatus = { mine: Session | null; theirs: Session | null } | null | undefined;

type SetTokens = (a: { start?: string; activity?: string }) => Promise<unknown>;

// The push-to-start token arrives once, often before Convex has a session, so tokens are kept here and sent when it does.
const TOKENS_KEY = 'live-tokens';
type Tokens = { start?: string; activity?: string };
const storedTokens = (): Tokens => {
  try {
    return JSON.parse(KV.getItemSync(TOKENS_KEY) ?? '{}');
  } catch {
    return {};
  }
};
const useTokens = create<Tokens>(storedTokens);
function saveTokens(t: Tokens) {
  useTokens.setState(t);
  KV.setItem(TOKENS_KEY, JSON.stringify(useTokens.getState())).catch(() => {});
}
/** A re-registered phone has a new, empty device row on the server. */
export const resendLiveTokens = () => useTokens.setState((t) => ({ ...t }), true);

/** While I am sharing live, the tracking task runs in high accuracy; when I stop it drops back (the upload reply covers a missed one). */
export function useLiveAccuracy(mine: boolean) {
  useEffect(() => {
    setLiveAccuracy(mine).catch(() => {}); // ponytail: no location permission: normal tracking is already off too
  }, [mine]);
}

/**
 * iOS: shows my partner's "on my way" as a Live Activity. The server starts it with a push (iOS 17.2+) and keeps it current; this hook
 * (a) hands the server the tokens it needs once `ready` (signed in, paired, registered), (b) starts it locally if no push did, (c) updates it while the app is open, (d) ends it.
 */
export function useLiveActivity(theirs: NonNullable<LiveStatus>['theirs'] | undefined, name: string, setTokens: SetTokens, ready: boolean) {
  const sig = theirs?.mode === 'onMyWay' ? `${theirs.dest}|${theirs.distanceM}|${theirs.etaMin}` : '';
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let off: { remove(): void } | undefined;
    import('expo-widgets').then(({ addPushToStartTokenListener }) => {
      off = addPushToStartTokenListener((e) => saveTokens({ start: e.activityPushToStartToken }));
    }).catch(() => {}); // ponytail: no native module in this build: Live Activity just doesn't show
    return () => off?.remove();
  }, []);

  const tokens = useTokens();
  useEffect(() => {
    const { start, activity } = tokens;
    if (ready && (start || activity)) setTokens({ start, activity }).catch(() => {}); // next launch or token change tries again
  }, [ready, tokens, setTokens]);

  useEffect(() => {
    if (Platform.OS !== 'ios' || theirs === undefined) return; // undefined = still loading: don't end a running activity
    (async () => {
      const activity = (await import('@/widgets/LiveShare')).default;
      const running = activity.getInstances();
      if (!theirs || theirs.mode !== 'onMyWay') {
        await Promise.all(running.map((a) => a.end('immediate')));
        if (useTokens.getState().activity) saveTokens({ activity: undefined }); // it belonged to the ended activity
        return;
      }
      const props = {
        name, distanceM: theirs.distanceM ?? 0, etaMin: theirs.etaMin, dest: theirs.dest ?? '',
        progress: theirs.startM && theirs.distanceM != null ? Math.min(1, Math.max(0, 1 - theirs.distanceM / theirs.startM)) : 0,
      };
      const a = running[0] ?? activity.start(props, 'twogether://map');
      if (running[0]) await a.update(props);
      const keep = (t: string | null) => (t ? saveTokens({ activity: t }) : undefined);
      keep(await a.getPushToken());
      a.addPushTokenListener((e) => keep(e.pushToken));
    })().catch(() => {}); // ponytail: Live Activities off in iOS settings, or older iOS: the "on my way" push still arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sig is the value of theirs
  }, [sig, name]);
}
