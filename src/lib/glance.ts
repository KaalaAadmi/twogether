// Pure helpers for the lock-screen widget (no React Native imports, so scripts can run them).
export type Glance = { name: string; distance: string; at: number; place: string | null }; // distance is already formatted ("3.2 km")
export type Entry = { date: Date; props: { name: string; distance: string; age: string; place?: string } };

const STEP = 5 * 60_000;
const STEPS = 24; // two hours of ahead-of-time labels; after that the text stays "over 2 h ago"

/** "6 min ago", "2 h ago". The widget cannot count time itself, so every label it will show is worked out here. */
export function shortAge(ms: number): string {
  const m = Math.floor(ms / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  return m < 24 * 60 ? `${Math.floor(m / 60)} h ago` : 'over a day ago';
}

/** One timeline entry every 5 minutes, each carrying the age it will be when it is shown. */
export function timeline(g: Glance, now: number): Entry[] {
  const base = { name: g.name, distance: g.distance, ...(g.place && { place: g.place }) };
  return Array.from({ length: STEPS }, (_, i) => {
    const date = now + i * STEP;
    return { date: new Date(date), props: { ...base, age: shortAge(date - g.at) } };
  });
}
