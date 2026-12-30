import { useEffect } from 'react';
import { Platform } from 'react-native';

import { distanceLabel } from '@/lib/freshness';
import { clearPostWidget } from '@/lib/postWidget';
import { timeline, type Glance } from '@/lib/glance';

export type { Glance };

/** What the server sends back after an upload (metres), turned into what the widget shows. */
export type Raw = Omit<Glance, 'distance'> & { distanceM: number };
export const toGlance = (r: Raw): Glance => ({ name: r.name, distance: distanceLabel(r.distanceM), at: r.at, place: r.place });

let last = '';
/** iOS only. A null glance (no partner location yet) leaves the widget as it was. */
export async function showOnWidget(g: Glance | null) {
  if (Platform.OS !== 'ios' || !g) return;
  const key = `${g.name}|${g.at}|${g.distance}`;
  if (key === last) return; // nothing new; don't reload the widget for nothing
  last = key;
  const widget = (await import('@/widgets/DistanceWidget')).default;
  widget.updateTimeline(timeline(g, Date.now()));
}

export async function clearWidget() {
  await clearPostWidget().catch(() => {});
  if (Platform.OS !== 'ios') return;
  last = '';
  (await import('@/widgets/DistanceWidget')).default.updateSnapshot({ name: 'Your partner', distance: '–', age: 'Open TwoGether' });
}

/** Keeps the widget current while the app is open (the background upload covers the rest). */
export function useWidgetSync(g: Glance | null | undefined) {
  const k = g && `${g.name}|${g.at}|${g.distance}|${g.place}`;
  useEffect(() => {
    if (g) showOnWidget(g).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- g is rebuilt every render; k is its value
  }, [k]);
}
