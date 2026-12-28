// Imported once from the root layout so the task is defined at top level (required by expo-task-manager).
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { getUploadKey, siteUrl } from '@/lib/device';

export const GEOFENCE_TASK = 'twogether-geofence';
// iOS monitors at most 20 regions per app, Android 100.
const MAX_REGIONS = Platform.OS === 'ios' ? 20 : 100;

TaskManager.defineTask<{ eventType: Location.GeofencingEventType; region: Location.LocationRegion }>(GEOFENCE_TASK, async ({ data, error }) => {
  if (error || !data?.region.identifier) return;
  const key = await getUploadKey();
  if (!key) return;
  const kind = data.eventType === Location.GeofencingEventType.Enter ? 'enter' : 'exit';
  try {
    await fetch(`${siteUrl()}/place-event`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ placeId: data.region.identifier, kind, at: Date.now() }),
    });
  } catch {
    // ponytail: an alert missed while offline is not replayed; stale "arrived" pushes are worse than none
  }
});

/** Replaces the watched regions with this person's own places. Safe to call on every change. */
export async function syncGeofences(places: { _id: string; lat: number; lng: number; radiusM: number }[]) {
  if (await Location.hasStartedGeofencingAsync(GEOFENCE_TASK)) await Location.stopGeofencingAsync(GEOFENCE_TASK);
  if (!places.length) return;
  await Location.startGeofencingAsync(
    GEOFENCE_TASK,
    places.slice(0, MAX_REGIONS).map((p) => ({
      identifier: p._id,
      latitude: p.lat,
      longitude: p.lng,
      radius: p.radiusM,
      notifyOnEnter: true,
      notifyOnExit: true,
    })),
  );
}
