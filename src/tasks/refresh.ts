// Imported once at startup so the task is defined at top level (required by expo-task-manager).
import * as Notifications from 'expo-notifications';
import KV from 'expo-sqlite/kv-store';
import * as TaskManager from 'expo-task-manager';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { distanceLabel } from '@/lib/freshness';
import { showLive } from '@/lib/liveUpdate';
import { refreshPostWidget } from '@/lib/postWidget';
import { sendFreshFix } from '@/tasks/location';

const REFRESH_TASK = 'twogether-refresh';

type Payload = { type?: unknown; name?: unknown; distanceM?: unknown; at?: unknown; title?: unknown; text?: unknown; short?: unknown; progress?: unknown; done?: unknown; end?: unknown };
// Android hands the push body over either as fields or as a JSON `dataString`; iOS as `dataString`.
const payload = (data: unknown): Payload | null => {
  const d = data as (Payload & { dataString?: unknown }) | null;
  if (d?.type) return d;
  try {
    return typeof d?.dataString === 'string' ? JSON.parse(d.dataString) : null;
  } catch {
    return null;
  }
};

const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit', hour12: false });

// The Android ongoing notification. Same identifier every time, so it is replaced in place, silently.
const notice = (title: string, body: string) =>
  Notifications.scheduleNotificationAsync({ identifier: 'distance', content: { title, body, sticky: true, autoDismiss: false }, trigger: { channelId: 'distance' } });

async function showDistance(p: Payload) {
  if (typeof p.name !== 'string' || typeof p.distanceM !== 'number' || typeof p.at !== 'number') return;
  const shared = Number(await KV.getItem('shared-at'));
  // A clock time, not "x min ago": the text is frozen once posted and pings are now far apart.
  const body = [`Checked at ${clock(p.at)}`, Date.now() - shared < 15 * 60_000 && `you shared yours at ${clock(shared)}`].filter(Boolean).join(' · ');
  await notice(`${p.name} is ${distanceLabel(p.distanceM)} away`, body);
}

/** Answers the partner's "Update" with no UI. On Android it also says so in the ongoing notification. */
async function answer(p: Payload) {
  if (!(await sendFreshFix('refresh'))) return false;
  if (Platform.OS === 'android' && typeof p.name === 'string') {
    // Visible on purpose: it keeps sharing open to them, and FCM demotes high-priority pushes that show nothing.
    await KV.setItem('shared-at', String(Date.now()));
    await notice(`Shared your location with ${p.name} · ${clock(Date.now())}`, 'You don’t need to do anything.').catch(() => {});
  }
  return true;
}

// Android data pushes and iOS background (content-available) pushes both land here, even with the app closed.
TaskManager.defineTask<Notifications.NotificationTaskPayload>(REFRESH_TASK, async ({ data }) => {
  const { NewData, NoData } = Notifications.BackgroundNotificationTaskResult;
  if ('actionIdentifier' in data) return NoData;
  const p = payload(data.data);
  if (p?.type === 'refresh') return (await answer(p)) ? NewData : NoData;
  if (p?.type === 'post') return refreshPostWidget().then(() => NewData, () => NoData); // no retry: opening the app redraws it
  if (p?.type === 'live') showLive(p);
  else if (p?.type === 'distance') await showDistance(p).catch(() => {}); // ponytail: no retry; a later upload sends a new one
  return NoData;
});

export const registerRefreshTask = () => Notifications.registerTaskAsync(REFRESH_TASK);

/** Only for the opt-in "tap to share" notification, sent when this phone didn't answer by itself. */
export function useShareOnTap() {
  const response = Notifications.useLastNotificationResponse();
  const done = useRef<string>(undefined);
  useEffect(() => {
    const id = response?.notification.request.identifier;
    if (!id || done.current === id || payload(response.notification.request.content.data)?.type !== 'refresh-tap') return;
    done.current = id;
    sendFreshFix('refresh');
  }, [response]);
}
