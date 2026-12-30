// The watched regions: my saved places plus one "stationary" circle around where this phone is now.
// They share ONE geofencing task on purpose: on iOS, stopping or re-registering any geofencing task clears every task's regions.
import * as Location from 'expo-location';
import KV from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';

import { haversineM } from '@convex/rules';

import { presence } from '@/lib/presence';

export const GEOFENCE_TASK = 'twogether-geofence';
export const STILL_ID = 'still';
const STILL_RADIUS_M = 200;
// iOS monitors at most 20 regions per app, Android 100. One is kept for the stationary circle.
const MAX_PLACES = (Platform.OS === 'ios' ? 20 : 100) - 1;

type Place = { _id: string; lat: number; lng: number; radiusM: number };
type Circle = { lat: number; lng: number; radius: number };

const PLACES_KEY = 'geo-places';
const STILL_KEY = 'geo-still';
const read = async <T>(key: string, empty: T): Promise<T> => {
  try {
    return JSON.parse((await KV.getItem(key)) ?? 'null') ?? empty;
  } catch {
    return empty;
  }
};

// One registration at a time, always from what is stored, so the two callers can't drop each other's regions.
let chain: Promise<void> = Promise.resolve();
function register() {
  const run = chain.then(async () => {
    const places = await read<Place[]>(PLACES_KEY, []);
    const still = presence ? null : await read<Circle | null>(STILL_KEY, null); // iOS: the native module has its own
    // Entry stays on for the stationary circle too: iOS only reports the next exit after it has seen the phone inside again.
    const region = (identifier: string, latitude: number, longitude: number, radius: number) =>
      ({ identifier, latitude, longitude, radius, notifyOnEnter: true, notifyOnExit: true });
    const regions = places.slice(0, MAX_PLACES).map((p) => region(p._id, p.lat, p.lng, p.radiusM));
    if (still) regions.push(region(STILL_ID, still.lat, still.lng, still.radius));
    if (regions.length) await Location.startGeofencingAsync(GEOFENCE_TASK, regions);
    else if (await Location.hasStartedGeofencingAsync(GEOFENCE_TASK)) await Location.stopGeofencingAsync(GEOFENCE_TASK);
    // Both calls above stop every region in the app, the native module's circle included.
    await presence?.rearm();
  });
  chain = run.catch(() => {});
  return run;
}

/** Registers the stored regions if an earlier attempt failed (it throws without "Always"). */
export async function resumeRegions() {
  if (!(await Location.hasStartedGeofencingAsync(GEOFENCE_TASK))) await register();
}

/** Replaces the watched places with this person's own. Safe to call on every change. */
export async function syncGeofences(places: Place[]) {
  await KV.setItem(PLACES_KEY, JSON.stringify(places.map(({ _id, lat, lng, radiusM }) => ({ _id, lat, lng, radiusM }))));
  await register();
}

/** Centres the stationary circle on this fix, unless the phone has barely moved from the current centre. */
export async function holdStill(fix: { lat: number; lng: number; accuracyM: number }) {
  if (presence) return presence.holdStill(fix.lat, fix.lng, fix.accuracyM);
  const current = await read<Circle | null>(STILL_KEY, null);
  if (current && haversineM(current, fix) < current.radius / 2) return;
  await KV.setItem(STILL_KEY, JSON.stringify({ lat: fix.lat, lng: fix.lng, radius: Math.max(STILL_RADIUS_M, fix.accuracyM) }));
  await register();
}

export async function clearRegions() {
  await KV.removeItem(PLACES_KEY);
  await KV.removeItem(STILL_KEY);
  await register();
}
