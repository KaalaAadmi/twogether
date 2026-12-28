// Imported once from the root layout so the task is defined at top level (required by expo-task-manager).
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { useEffect, useRef } from 'react';

import { ageLabel, distanceLabel } from '@/lib/freshness';
import { showLive } from '@/lib/liveUpdate';
import { report } from '@/tasks/location';

const REFRESH_TASK = 'twogether-refresh';

/** Gets a fix now and uploads it. Does nothing (and never throws) without permission or a GPS fix. */
export async function sendFreshFix() {
  try {
    const fix = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    await report([fix]);
  } catch {
    // ponytail: no retry; the normal tracking task keeps reporting, and the asker can press Update again
  }
}

type Payload = { type?: unknown; name?: unknown; distanceM?: unknown; at?: unknown; title?: unknown; text?: unknown; short?: unknown; progress?: unknown; done?: unknown; end?: unknown };
// Android hands the push body over either as fields or as a JSON `dataString`.
const payload = (data: unknown): Payload | null => {
  const d = data as (Payload & { dataString?: unknown }) | null;
  if (d?.type) return d;
  try {
    return typeof d?.dataString === 'string' ? JSON.parse(d.dataString) : null;
  } catch {
    return null;
  }
};
const isRefresh = (data: unknown) => payload(data)?.type === 'refresh';

/** Android: the ongoing "distance" notification. Same identifier every time, so it is replaced in place, silently. */
async function showDistance(p: Payload) {
  if (typeof p.name !== 'string' || typeof p.distanceM !== 'number' || typeof p.at !== 'number') return;
  await Notifications.scheduleNotificationAsync({
    identifier: 'distance',
    content: { title: `${p.name} is ${distanceLabel(p.distanceM)} away`, body: ageLabel(Date.now() - p.at), sticky: true, autoDismiss: false },
    trigger: { channelId: 'distance' },
  });
}

// Android: the data-only push lands here, even with the app closed.
TaskManager.defineTask<Notifications.NotificationTaskPayload>(REFRESH_TASK, async ({ data }) => {
  if ('actionIdentifier' in data) return Notifications.BackgroundNotificationTaskResult.NoData;
  const p = payload(data.data);
  if (p?.type === 'refresh') await sendFreshFix();
  else if (p?.type === 'live') showLive(p);
  else if (p?.type === 'distance') await showDistance(p).catch(() => {}); // ponytail: no retry; the next upload sends a new one
  return Notifications.BackgroundNotificationTaskResult.NoData;
});

export const registerRefreshTask = () => Notifications.registerTaskAsync(REFRESH_TASK);

/** iOS: tapping the visible "would like to see where you are" notification sends a fix once the app is open and unlocked. */
export function useRefreshOnTap() {
  const response = Notifications.useLastNotificationResponse();
  const done = useRef<string>(undefined);
  useEffect(() => {
    const id = response?.notification.request.identifier;
    if (!id || done.current === id || !isRefresh(response.notification.request.content.data)) return;
    done.current = id;
    sendFreshFix();
  }, [response]);
}
