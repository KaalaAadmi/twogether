// Imported once at startup so the task is defined at top level (required by expo-task-manager).
import * as Location from 'expo-location';
import KV from 'expo-sqlite/kv-store';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { isCrossing } from '@convex/rules';

import { getUploadKey, renewKey, siteUrl } from '@/lib/device';
import { withKeyRetry } from '@/lib/rekey';
import { applyTracking, sendFreshFix } from '@/tasks/location';
import { GEOFENCE_TASK, STILL_ID } from '@/tasks/regions';

TaskManager.defineTask<{ eventType: Location.GeofencingEventType; region: Location.LocationRegion }>(GEOFENCE_TASK, async ({ data, error }) => {
  const id = data?.region.identifier;
  if (error || !id) return;
  const kind = data.eventType === Location.GeofencingEventType.Enter ? 'enter' : 'exit';

  if (id === STILL_ID) {
    if (kind !== 'exit') return;
    // iOS may have paused updates while still; wake them. The upload then moves the circle to the new spot.
    if (Platform.OS === 'ios') await applyTracking(true).catch(() => {});
    await sendFreshFix('geofence');
    return;
  }

  // Registering regions (which now happens after every move) reports each one's current state: only send real changes.
  const before = await KV.getItem(`geo-state:${id}`);
  await KV.setItem(`geo-state:${id}`, kind);
  if (!isCrossing(before, kind)) return;
  const at = Date.now();
  const post = (key: string) =>
    fetch(`${siteUrl()}/place-event`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ placeId: id, kind, at }),
    });
  try {
    await withKeyRetry(post, await getUploadKey(), renewKey);
  } catch {
    // ponytail: an alert missed while offline is not replayed; stale "arrived" pushes are worse than none
  }
});
