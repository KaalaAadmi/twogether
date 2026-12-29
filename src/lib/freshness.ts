export type Fresh = 'fresh' | 'recent' | 'stale';

// Green < 20 min (a 15 min heartbeat plus slack), amber < 1 h, grey older.
export function freshness(ageMs: number): Fresh {
  return ageMs < 20 * 60_000 ? 'fresh' : ageMs < 60 * 60_000 ? 'recent' : 'stale';
}

/** "35 min ago". */
export function ago(ageMs: number): string {
  const m = Math.floor(ageMs / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.floor(h / 24)} d ago`;
}

// "Checked", not "seen": a quiet phone is usually just sitting still, not offline.
export const ageLabel = (ageMs: number) => (ageMs < 60_000 ? 'Updated just now' : `Last checked ${ago(ageMs)}`);

/** "09:12", or "Mon 09:12" when that wasn't today. */
export function clockSince(ms: number, now: number): string {
  const d = new Date(ms);
  const t = d.toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit', hour12: false });
  return d.toDateString() === new Date(now).toDateString() ? t : `${d.toLocaleDateString('en-IE', { weekday: 'short' })} ${t}`;
}

/** "At Home since 09:12". Under 10 min of staying put, just the place (or nothing). */
export function stayLabel(place: string | null, since: number | null, now: number): string | null {
  if (since === null || now - since < 10 * 60_000) return place && `At ${place}`;
  return `${place ? `At ${place}` : 'Same spot'} since ${clockSince(since, now)}`;
}

// Zoom that fits `distM` across ~45% of a phone-width view at `lat` (Web-Mercator, 156543 m/px at zoom 0).
export function zoomFor(distM: number, lat: number): number {
  const mpp = Math.max(distM, 100) * 2.2 / 400;
  return Math.min(17, Math.max(3, Math.floor(Math.log2((156543 * Math.cos((lat * Math.PI) / 180)) / mpp))));
}

export function distanceLabel(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`;
}
