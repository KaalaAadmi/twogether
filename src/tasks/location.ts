// Imported once from the root layout so the task is defined at top level (required by expo-task-manager).
import * as Battery from 'expo-battery';
import * as Location from 'expo-location';
import KV from 'expo-sqlite/kv-store';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { getUploadKey, siteUrl } from '@/lib/device';
import { showOnWidget, toGlance, type Raw } from '@/lib/widget';

export const LOCATION_TASK = 'twogether-location';

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  await report(data.locations);
});

/** Uploads fixes with this phone's battery level. Shared by the tracking task and the "send me a fresh fix" push. */
export async function report(locations: Location.LocationObject[]) {
  const key = await getUploadKey();
  if (!key) return;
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
  }));
  await upload(key, points);
}

type Point = { lat: number; lng: number; accuracyM: number; recordedAt: number; battery?: number; charging?: boolean };

const QUEUE_KEY = 'location-queue';
// Server accepts at most 200 points per request; keep the newest 200 offline.
const QUEUE_MAX = 200;

let uploading: Promise<void> | undefined;

/** Sends queued + new points. On network/5xx failure they stay queued; on 4xx they are dropped (a retry can't fix them). */
export function upload(key: string, fresh: Point[]) {
  // Serialise runs so two task invocations can't both read the same queue.
  uploading = (uploading ?? Promise.resolve()).then(() => send(key, fresh)).catch(() => {});
  return uploading;
}

async function send(key: string, fresh: Point[]) {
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
  try {
    const res = await fetch(`${siteUrl()}/location`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ points }),
    });
    keep = res.status >= 500;
    if (res.ok) (async () => {
      const r = (await res.json().catch(() => null)) as { glance: Raw | null; live: boolean } | null;
      if (!r) return;
      await Promise.all([showOnWidget(r.glance && toGlance(r.glance)), r.live ? undefined : setLiveAccuracy(false)]);
    })().catch(() => {}); // ponytail: the widget just keeps its last value, and accuracy is reset on the next reply
  } catch {
    // offline: keep
  }
  if (keep) await KV.setItem(QUEUE_KEY, JSON.stringify(points));
  else if (queued.length) await KV.removeItem(QUEUE_KEY);
}

const LIVE_KEY = 'live-accuracy';

function options(live: boolean): Location.LocationTaskOptions {
  return {
    // Live sharing: a fix every 5 to 10 s. Normal: balanced, about every 100 m.
    accuracy: live ? Location.Accuracy.High : Location.Accuracy.Balanced,
    distanceInterval: live ? 10 : 100,
    // ponytail: PRD's 3 min starting value, tune after the Samsung soak test
    timeInterval: Platform.OS === 'android' ? (live ? 5000 : 3 * 60_000) : undefined,
    activityType: Location.ActivityType.Other,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'TwoGether',
      notificationBody: live ? 'Sharing your live location' : 'Sharing your location with your partner',
    },
  };
}

export async function startTracking() {
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) return;
  await Location.startLocationUpdatesAsync(LOCATION_TASK, options((await KV.getItem(LIVE_KEY)) === '1'));
}

/** Live sharing on = high accuracy and frequent fixes; off = back to normal. Restarts the task only when the mode really changes. */
export async function setLiveAccuracy(on: boolean) {
  if ((await KV.getItem(LIVE_KEY)) === (on ? '1' : null)) return;
  if (on) await KV.setItem(LIVE_KEY, '1');
  else await KV.removeItem(LIVE_KEY);
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  await Location.startLocationUpdatesAsync(LOCATION_TASK, options(on));
}
