// Google's fixed event palette (colors.get returns these same 11 for every account).
export const COLORS = [
  ['1', 'Lavender', '#7986cb'], ['2', 'Sage', '#33b679'], ['3', 'Grape', '#8e24aa'], ['4', 'Flamingo', '#e67c73'],
  ['5', 'Banana', '#f6bf26'], ['6', 'Tangerine', '#f4511e'], ['7', 'Peacock', '#039be5'], ['8', 'Graphite', '#616161'],
  ['9', 'Blueberry', '#3f51b5'], ['10', 'Basil', '#0b8043'], ['11', 'Tomato', '#d50000'],
] as const;
// Google's 24 calendar colours as name, classic hex, modern hex. The API reports the classic one; Google's own apps show the modern one.
const CALENDAR_COLORS = `Cocoa ac725e 795548,Flamingo d06b64 e67c73,Tomato f83a22 d50000,Tangerine fa573c f4511e,Pumpkin ff7537 ef6c00,Mango ffad46 f09300,
Eucalyptus 42d692 009688,Basil 16a765 0b8043,Pistachio 7bd148 7cb342,Avocado b3dc6c c0ca33,Citron fbe983 e4c441,Banana fad165 f6bf26,Sage 92e1c0 33b679,
Peacock 9fe1e7 039be5,Cobalt 9fc6e7 4285f4,Blueberry 4986e7 3f51b5,Lavender 9a9cff 7986cb,Wisteria b99aff b39ddb,Graphite c2c2c2 616161,Birch cabdbf a79b8e,
Radicchio cca6ac ad1457,Cherry Blossom f691b2 d81b60,Grape cd74e6 8e24aa,Amethyst a47ae2 9e69af`.split(/,\s*/).map((s) => {
  const p = s.split(' '), modern = `#${p.pop()}`, classic = `#${p.pop()}`;
  return { name: p.join(' '), classic, modern };
});
/** The shared calendar's own colour. A custom colour is kept as it is and has no Google name. */
export function ownColor(hex?: string | null): { hex: string; name: string } {
  if (!hex) return { hex: '#A39BA0', name: 'Calendar colour' };
  const c = CALENDAR_COLORS.find((x) => x.classic === hex.toLowerCase() || x.modern === hex.toLowerCase());
  return c ? { hex: c.modern, name: c.name } : { hex, name: 'Calendar colour' };
}
// An event without a colour of its own takes the calendar's (`own`).
export const colorHex = (id?: string | null, own?: string | null) => COLORS.find((c) => c[0] === id)?.[2] ?? ownColor(own).hex;
export const colorName = (id?: string | null, own?: string | null) => COLORS.find((c) => c[0] === id)?.[1] ?? ownColor(own).name;

const pad = (n: number) => String(n).padStart(2, '0');
/** YYYY-MM-DD in the phone's own time zone. */
export const localDate = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export type Ev = { start: string; end: string; allDay: boolean };
/** The day an event is listed under: its date if all-day, else its start in local time. */
export const dayOf = (e: Ev) => (e.allDay ? e.start : localDate(Date.parse(e.start)));
export const timeOf = (ms: number) => new Date(ms).toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit', hour12: false });
export const whenLabel = (e: Ev) => (e.allDay ? 'All day' : timeOf(Date.parse(e.start)));
export const dayLabel = (date: string, today: string) =>
  `${date === today ? 'Today · ' : ''}${new Date(`${date}T12:00:00`).toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' })}`;

/** Cells for a Monday-first month grid: null = padding, else the YYYY-MM-DD date. */
export function monthCells(year: number, month0: number): (string | null)[] {
  const lead = (new Date(year, month0, 1).getDay() + 6) % 7;
  const days = new Date(year, month0 + 1, 0).getDate();
  return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${year}-${pad(month0 + 1)}-${pad(i + 1)}`)];
}
export const shiftDate = (date: string, days: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + days); return localDate(d.getTime()); };
