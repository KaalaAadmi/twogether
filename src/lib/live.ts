import { useEffect } from 'react';
import { Platform } from 'react-native';

import { setLiveAccuracy } from '@/tasks/location';

type Session = { mode: 'timed' | 'onMyWay'; endsAt: number | null; dest: string | null; destLat: number | null; destLng: number | null; distanceM: number | null; etaMin: number | null; startM: number | null };
export type LiveStatus = { mine: Session | null; theirs: Session | null } | null | undefined;

type SetTokens = (a: { start?: string; activity?: string }) => Promise<unknown>;

/** While I am sharing live, the tracking task runs in high accuracy; when I stop it drops back (the upload reply covers a missed one). */
export function useLiveAccuracy(mine: boolean) {
  useEffect(() => {
    setLiveAccuracy(mine).catch(() => {}); // ponytail: no location permission: normal tracking is already off too
  }, [mine]);
}

/**
 * iOS: shows my partner's "on my way" as a Live Activity. The server starts it with a push (iOS 17.2+) and keeps it current; this hook
 * (a) hands the server the tokens it needs, (b) starts it locally if no push did, (c) updates it while the app is open, (d) ends it.
 */
export function useLiveActivity(theirs: NonNullable<LiveStatus>['theirs'] | undefined, name: string, setTokens: SetTokens) {
  const sig = theirs?.mode === 'onMyWay' ? `${theirs.dest}|${theirs.distanceM}|${theirs.etaMin}` : '';
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let off: { remove(): void } | undefined;
    import('expo-widgets').then(({ addPushToStartTokenListener }) => {
      off = addPushToStartTokenListener((e) => void setTokens({ start: e.activityPushToStartToken }).catch(() => {}));
    }).catch(() => {}); // ponytail: no native module in this build: Live Activity just doesn't show
    return () => off?.remove();
  }, [setTokens]);

  useEffect(() => {
    if (Platform.OS !== 'ios' || theirs === undefined) return; // undefined = still loading: don't end a running activity
    (async () => {
      const activity = (await import('@/widgets/LiveShare')).default;
      const running = activity.getInstances();
      if (!theirs || theirs.mode !== 'onMyWay') {
        await Promise.all(running.map((a) => a.end('immediate')));
        return;
      }
      const props = {
        name, distanceM: theirs.distanceM ?? 0, etaMin: theirs.etaMin, dest: theirs.dest ?? '',
        progress: theirs.startM && theirs.distanceM != null ? Math.min(1, Math.max(0, 1 - theirs.distanceM / theirs.startM)) : 0,
      };
      const a = running[0] ?? activity.start(props, 'twogether://map');
      if (running[0]) await a.update(props);
      const send = (t: string | null) => (t ? setTokens({ activity: t }).catch(() => {}) : undefined);
      await send(await a.getPushToken());
      a.addPushTokenListener((e) => void send(e.pushToken));
    })().catch(() => {}); // ponytail: Live Activities off in iOS settings, or older iOS: the "on my way" push still arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sig is the value of theirs
  }, [sig, name]);
}
