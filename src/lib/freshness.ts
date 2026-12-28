export type Fresh = 'fresh' | 'recent' | 'stale';

// Green < 15 min, amber < 1 h, grey older (PRD).
export function freshness(ageMs: number): Fresh {
  return ageMs < 15 * 60_000 ? 'fresh' : ageMs < 60 * 60_000 ? 'recent' : 'stale';
}

export function ageLabel(ageMs: number): string {
  const m = Math.floor(ageMs / 60_000);
  if (m < 1) return 'Updated just now';
  if (m < 60) return `Updated ${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `Last seen ${h} h ago` : `Last seen ${Math.floor(h / 24)} d ago`;
}

// Zoom that fits `distM` across ~45% of a phone-width view at `lat` (Web-Mercator, 156543 m/px at zoom 0).
export function zoomFor(distM: number, lat: number): number {
  const mpp = Math.max(distM, 100) * 2.2 / 400;
  return Math.min(17, Math.max(3, Math.floor(Math.log2((156543 * Math.cos((lat * Math.PI) / 180)) / mpp))));
}

export function distanceLabel(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`;
}
