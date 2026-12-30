import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import * as Battery from 'expo-battery';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Banner, Button, Group, Label, Row } from '@/components/ui';
import { backgroundRefreshOn } from '@/lib/appRefresh';
import { ageLabel, freshness } from '@/lib/freshness';
import { useNow } from '@/lib/now';
import { presence, type PresenceEvent, type PresenceStatus } from '@/lib/presence';
import { describeTry } from '@/lib/rekey';
import { status } from '@/lib/theme';
import { useLastTry } from '@/tasks/location';

const SLEEP_KEY = 'neverSleeping';
const android = Platform.OS === 'android';
const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit', hour12: false });

/** Live checks for background reporting; re-runs when the app returns from system Settings. */
export function BackgroundHealth() {
  const data = useQuery(api.locations.pair);
  const now = useNow();
  const [loc, setLoc] = useState<boolean | null>(null);
  const [unrestricted, setUnrestricted] = useState<boolean | null>(null);
  const [refreshOff, setRefreshOff] = useState<boolean | null>(null); // iOS Background App Refresh
  const live = !!useQuery(api.live.status)?.mine;
  // ponytail: Android has no API to read "Never sleeping apps", so this one is self-reported. Revisit if a native module appears.
  const [slept, setSlept] = useState(() => SecureStore.getItem(SLEEP_KEY) === '1');
  const [native, setNative] = useState<{ status: PresenceStatus; log: PresenceEvent[] } | null>(null); // iOS only

  const check = useCallback(async () => {
    setLoc((await Location.getBackgroundPermissionsAsync()).granted);
    if (android) setUnrestricted(!(await Battery.isBatteryOptimizationEnabledAsync()));
    else {
      const on = await backgroundRefreshOn();
      setRefreshOff(on === null ? null : !on);
    }
    if (presence) setNative({ status: await presence.status(), log: await presence.recentLog() });
  }, []);
  useEffect(() => {
    const run = () => void check().catch(() => {});
    const t = setTimeout(run, 0); // async, so the first result lands outside the effect body
    const sub = AppState.addEventListener('change', (s) => s === 'active' && run());
    const uploads = presence?.addListener('onUpload', run);
    return () => { clearTimeout(t); sub.remove(); uploads?.remove(); };
  }, [check]);

  const markSlept = (v: boolean) => {
    setSlept(v);
    SecureStore.setItemAsync(SLEEP_KEY, v ? '1' : '0').catch(() => {});
  };

  const lastTry = useLastTry((x) => x.last);
  const last = data?.me?.recordedAt;
  const age = last ? Math.max(0, now - last) : null;
  const allOk = loc === true && (android ? unrestricted === true && slept : refreshOff === false);
  // An iPhone sitting still may honestly be quiet for longer than a heartbeat, so only "grey" counts against it.
  const reporting = age !== null && (android ? freshness(age) === 'fresh' : freshness(age) !== 'stale');

  const gaps = useQuery(api.locations.myGaps) ?? [];
  const tick = <Icon name="check" size={18} color={status.fresh} width={2.6} />;
  const fix = (label: string) => <Button sm kind="soft" label={label} onPress={() => Linking.openSettings()} />;
  const ok = allOk && reporting;
  const move = native?.status.lastUpload;

  return (
    <View>
      <Banner kind={ok ? 'ok' : 'warn'}>
        {age === null ? 'No update from this phone yet.' : ok ? `Reporting normally. ${ageLabel(age)}.` : `${ageLabel(age)}. ${allOk ? 'Walk around a little and it should refresh.' : 'Fix the items below so it keeps updating.'}`}
      </Banner>
      {lastTry && <Text accessibilityLiveRegion="polite" className="mt-2 px-1 text-[13px] text-muted">{describeTry(lastTry)}</Text>}
      <Label>How this phone shares</Label>
      <View className="gap-2 rounded-[22px] bg-soft p-4">
        <Text className="text-[13px] text-ink">
          {live ? 'Live sharing: a fix every few seconds until it ends.'
            : android ? 'A fix about every 15 minutes, and when you leave the spot you’re in.'
              : 'Updates when you move a few hundred metres, arrive or leave somewhere, when your partner taps Update, and when you open the app. A force-quit app can’t update.'}
        </Text>
        {android && <Text className="text-[13px] text-muted">“Update” from your partner works with the app closed, but not if you force-quit it.</Text>}
        {native && (
          <>
            <Text className="text-[13px] text-muted">
              {`Running: ${[native.status.slc && 'significant moves', native.status.visits && 'visits', native.status.region && 'the circle around you', live && 'live updates'].filter(Boolean).join(', ') || 'nothing (needs “Always”)'}`}
            </Text>
            <Text className="text-[13px] text-muted">
              {move ? `Last move update ${clock(move.at)} · ${move.ok ? 'sent' : move.status ? `error ${move.status}` : 'offline'}` : 'No move update yet'}
              {native.status.queued ? ` · ${native.status.queued} waiting` : ''}
            </Text>
          </>
        )}
      </View>
      <Label>Checks</Label>
      <Group>
        <Row icon={loc ? 'check' : 'warn'} title={Platform.OS === 'ios' ? 'Location: Always' : 'Location: Allow all the time'} sub={loc === false ? 'Without this, updates stop when the app is closed.' : undefined} right={loc ? tick : fix('Fix')} />
        {!android && <Row icon={refreshOff === false ? 'check' : 'warn'} title="Background App Refresh" sub={refreshOff ? 'Off or restricted (check Settings and Low Power Mode).' : undefined} right={refreshOff === false ? tick : fix('Fix')} />}
        {android && <Row icon={unrestricted ? 'check' : 'warn'} title="Battery: Unrestricted" sub={unrestricted ? undefined : 'Settings › Apps › TwoGether › Battery'} right={unrestricted ? tick : fix('Fix')} />}
        {android && <Row icon={slept ? 'check' : 'warn'} title="Never sleeping apps" sub={slept ? 'Marked as added' : 'Battery › Background usage limits › Never sleeping apps › add TwoGether'} right={slept ? tick : <Button sm kind="soft" label="I’ve added it" onPress={() => markSlept(true)} />} />}
      </Group>
      {android && slept && (
        <Pressable accessibilityRole="button" onPress={() => markSlept(false)} className="min-h-11 items-center justify-center"><Text className="text-[13px] text-muted">Not added after all</Text></Pressable>
      )}
      <Label>Recent gaps (7 days)</Label>
      <View className="rounded-[22px] bg-soft p-4">
        <View accessible accessibilityLabel={`Longest silence per day: ${gaps.map((g) => `${Math.round(g / 60_000)} minutes`).join(', ')}`} className="h-[60px] flex-row items-end gap-[5px]">
          {gaps.map((g, i) => (
            <View key={i} className="flex-1 rounded-[5px]" style={{ height: 8 + Math.min(g / 3_600_000, 5) * 9, backgroundColor: g > 3_600_000 ? status.recent : status.fresh }} />
          ))}
        </View>
        <Text className="mt-2 text-[13px] text-muted">Longest silence per day. Amber over 1 h.</Text>
      </View>
      {native && (
        <>
          <Label>Recent location events</Label>
          <View className="gap-1 rounded-[22px] bg-soft p-4">
            {native.log.length === 0 && <Text className="text-[13px] text-muted">Nothing yet.</Text>}
            {[...native.log].reverse().map((e, i) => (
              <Text key={i} className="text-[13px] text-muted">
                {[clock(e.at), e.kind, e.accuracyM !== undefined && `±${Math.round(e.accuracyM)} m`, e.radiusM !== undefined && `${e.radiusM} m radius`, e.status].filter(Boolean).join(' · ')}
              </Text>
            ))}
          </View>
        </>
      )}
    </View>
  );
}
