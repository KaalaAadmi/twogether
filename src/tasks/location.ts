// Imported once at startup so the task is defined at top level (required by expo-task-manager).
import * as Battery from 'expo-battery';
import * as Location from 'expo-location';
import KV from 'expo-sqlite/kv-store';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { create } from 'zustand';

import type { Trigger } from '@convex/rules';

import { getUploadKey, renewKey, siteUrl, unlockUploadKey } from '@/lib/device';
import { presence } from '@/lib/presence';
import { withKeyRetry, type LastTry } from '@/lib/rekey';
import { showOnWidget, toGlance, type Raw } from '@/lib/widget';
import { holdStill } from '@/tasks/regions';

export const LOCATION_TASK = 'twogether-location';

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  const live = (await KV.getItem(LIVE_KEY)) === '1';
  // iOS: these are continuous updates left over from an older build or a finished live share; turn them off.
  if (presence && !live) await startTracking().catch(() => {}); // copies the key across first: the module won't start without it
  await report(data.locations, live ? 'live' : Platform.OS === 'android' ? 'heartbeat' : 'move');
});

/** A position now: one under a minute old if `cached` allows and the phone has it, otherwise a new Balanced fix. null if none within 20 s. */
async function getFix(cached: boolean) {
  const recent = cached ? await Location.getLastKnownPositionAsync({ maxAge: 60_000 }) : null;
  if (recent) return recent;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => (timer = setTimeout(resolve, 20_000, null)));
  try {
    return await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Gets a fix and uploads it. true only if the server took it; never throws. Fits iOS's ~30 s background window. */
export async function sendFreshFix(trigger: Trigger) {
  try {
    if (presence) {
      // expo-location's one-shot fix can't run in the background, so an iPhone's goes through the native module.
      const key = (await getUploadKey()) ?? (await renewKey(null));
      if (!key) return false;
      await presence.configure(siteUrl(), key); // an install updating from an older build may not have it there yet
      return await presence.requestFixAndUpload(trigger);
    }
    // Leaving the stationary circle needs a new fix: a cached one may be the very point the circle is centred on.
    const fix = await getFix(trigger !== 'geofence' && trigger !== 'foreground');
    return !!fix && (await report([fix], trigger));
  } catch {
    return false; // ponytail: no retry; the next heartbeat or another Update covers it
  }
}

/** Uploads fixes with this phone's battery level and why they were taken. */
export async function report(locations: Location.LocationObject[], trigger: Trigger) {
  let battery: number | undefined;
  let charging: boolean | undefined;
  try {
    const level = await Battery.getBatteryLevelAsync();
    if (level >= 0) battery = Math.round(level * 100);
    const state = await Battery.getBatteryStateAsync();
    charging = state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL;
  } catch {
    // ponytail: battery is optional; send the position without it
  }
  const points = locations.map((l) => ({
    lat: l.coords.latitude,
    lng: l.coords.longitude,
    accuracyM: l.coords.accuracy ?? 100,
    recordedAt: l.timestamp,
    battery,
    charging,
    trigger,
  }));
  return upload(points);
}

type Point = { lat: number; lng: number; accuracyM: number; recordedAt: number; battery?: number; charging?: boolean; trigger?: Trigger };

const QUEUE_KEY = 'location-queue';
// Server accepts at most 200 points per request; keep the newest 200 offline.
const QUEUE_MAX = 200;

let uploading: Promise<boolean> | undefined;

const LAST_KEY = 'last-upload';
const storedTry = (): LastTry | null => {
  try {
    return JSON.parse(KV.getItemSync(LAST_KEY) ?? 'null');
  } catch {
    return null;
  }
};
/** The last upload attempt on this phone, for Background health. */
export const useLastTry = create<{ last: LastTry | null }>(() => ({ last: storedTry() }));

/** Sends queued + new points; true if the server accepted them. They stay queued on network/5xx failure or a rejected key; other 4xx drop them (a retry can't fix them). */
export function upload(fresh: Point[]) {
  // Serialise runs so two task invocations can't both read the same queue.
  uploading = (uploading ?? Promise.resolve(true)).then(() => send(fresh)).catch(() => false);
  return uploading;
}

async function send(fresh: Point[]) {
  let queued: Point[] = [];
  try {
    queued = JSON.parse((await KV.getItem(QUEUE_KEY)) ?? '[]');
  } catch {
    // ponytail: corrupt queue is discarded
  }
  const points = [...queued, ...fresh]
    .sort((a, b) => a.recordedAt - b.recordedAt)
    .slice(-QUEUE_MAX);
  let keep = true;
  let sent = false;
  let status: LastTry['status'] = 'offline';
  let rekeyed = false;
  // A hung request would block every later upload (they run one at a time) and outlast the background window.
  const post = async (key: string) => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 8_000);
    try {
      return await fetch(`${siteUrl()}/location`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({ points }),
        signal: abort.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    const out = await withKeyRetry(post, await getUploadKey(), renewKey);
    rekeyed = out.rekeyed;
    const res = out.res;
    status = res?.status ?? 'no-key';
    // No key at all (signed out): nothing is stored, or it would be uploaded after the next sign-in.
    keep = !!res && (res.status >= 500 || res.status === 401);
    sent = !!res?.ok;
    if (res?.ok) await afterUpload((await res.json().catch(() => null)) as Reply | null, points[points.length - 1]);
  } catch {
    // offline: keep
  }
  const last = { at: Date.now(), status, rekeyed };
  useLastTry.setState({ last });
  await KV.setItem(LAST_KEY, JSON.stringify(last)).catch(() => {});
  if (keep) await KV.setItem(QUEUE_KEY, JSON.stringify(points));
  else if (queued.length) await KV.removeItem(QUEUE_KEY);
  return sent;
}

type Reply = { glance: Raw | null; live: boolean };

// Awaited, not fire-and-forget: a background wake is suspended as soon as its task returns.
async function afterUpload(r: Reply | null, newest?: Point) {
  if (!r) return;
  // ponytail: failures are ignored: the widget keeps its last value, and the next upload sets the circle and accuracy again
  await Promise.allSettled([
    showOnWidget(r.glance && toGlance(r.glance)),
    r.live ? undefined : setLiveAccuracy(false),
    !r.live && newest && Date.now() - newest.recordedAt < 15 * 60_000 ? holdStill(newest) : undefined,
  ]);
}

// An upload the native module made itself, while JS happens to be running.
let renewedAt = 0;
presence?.addListener('onUpload', async (u) => {
  const last: LastTry = { at: u.at, status: u.status ?? 'offline', rekeyed: false };
  useLastTry.setState({ last });
  await KV.setItem(LAST_KEY, JSON.stringify(last)).catch(() => {});
  if (u.body) {
    let reply: Reply | null = null;
    try {
      reply = JSON.parse(u.body);
    } catch {
      // the widget keeps its last value
    }
    await afterUpload(reply).catch(() => {});
  }
  // A rejected key keeps the points queued; a new one sends them. Rarely, in case the server rejects that one too.
  if (u.status === 401 && Date.now() - renewedAt > 10 * 60_000) {
    renewedAt = Date.now();
    await renewKey(await getUploadKey()).catch(() => {});
  }
});

const LIVE_KEY = 'live-accuracy';
// Bump whenever options() changes, so installed phones pick the new options up.
const CONFIG_VERSION = Platform.OS === 'ios' ? 4 : 3;
const CONFIG_KEY = 'tracking-config';

function options(live: boolean): Location.LocationTaskOptions {
  const android = Platform.OS === 'android';
  return {
    // Live sharing: a fix every 5 to 10 s. Normal: a 15 min heartbeat on Android. iOS only uses these live (see applyTracking).
    accuracy: live ? Location.Accuracy.High : Location.Accuracy.Balanced,
    distanceInterval: live ? 10 : android ? 0 : 200,
    timeInterval: android ? (live ? 5000 : 15 * 60_000) : undefined,
    activityType: Location.ActivityType.Other,
    // iOS powers the GPS down when the phone stops moving. The stationary geofence wakes it again.
    pausesUpdatesAutomatically: !live,
    showsBackgroundLocationIndicator: live,
    foregroundService: {
      notificationTitle: 'TwoGether',
      notificationBody: live ? 'Sharing your live location' : 'Sharing your location with your partner',
    },
  };
}

let applying: Promise<void> = Promise.resolve();
/**
 * Makes what is running match the wanted mode. Starting an already-started task just replaces its options, so there is no
 * stop first and no gap. In normal mode an iPhone runs no continuous updates at all, only the low-power native module.
 */
export function applyTracking() {
  const run = applying.then(async () => {
    const live = (await KV.getItem(LIVE_KEY)) === '1';
    if (presence && !live) {
      if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
      await KV.removeItem(CONFIG_KEY);
      return presence.startNormal(); // after the stop, which also turns significant changes off
    }
    await presence?.startNormal(); // keeps running underneath a live share
    // iOS starts updates with only "While Using", so the permission is part of the config: granting "Always" restarts them.
    const always = (await Location.getBackgroundPermissionsAsync()).granted;
    const want = `${CONFIG_VERSION}:${live ? 'live' : 'normal'}:${always ? 'always' : 'open'}`;
    const started = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK);
    if (started && (await KV.getItem(CONFIG_KEY)) === want) return;
    try {
      await Location.startLocationUpdatesAsync(LOCATION_TASK, options(live));
      await KV.setItem(CONFIG_KEY, want);
    } catch (e) {
      // Android refuses to (re)start a foreground service from the background. Change only the request; the running
      // service stays, and clearing the key makes the next app open apply the full options.
      if (Platform.OS !== 'android' || !started) throw e;
      await Location.startLocationUpdatesAsync(LOCATION_TASK, { ...options(live), foregroundService: undefined });
      await KV.removeItem(CONFIG_KEY);
    }
  });
  applying = run.catch(() => {});
  return run;
}

export async function startTracking() {
  await unlockUploadKey();
  await applyTracking();
}

/** Live sharing on = high accuracy and frequent fixes; off = back to normal. */
export async function setLiveAccuracy(on: boolean) {
  if ((await KV.getItem(LIVE_KEY)) === (on ? '1' : null)) return;
  if (on) await KV.setItem(LIVE_KEY, '1');
  else await KV.removeItem(LIVE_KEY);
  await applyTracking();
}

/** Forgets everything this file stored (sign-out, unpair). */
export async function stopLocationTask() {
  await applying;
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  for (const k of [LIVE_KEY, CONFIG_KEY, QUEUE_KEY, LAST_KEY]) await KV.removeItem(k);
  useLastTry.setState({ last: null });
}
