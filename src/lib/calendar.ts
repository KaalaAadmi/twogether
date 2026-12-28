// Google's fixed event palette (colors.get returns these same 11 for every account).
export const COLORS = [
  ['1', 'Lavender', '#7986cb'], ['2', 'Sage', '#33b679'], ['3', 'Grape', '#8e24aa'], ['4', 'Flamingo', '#e67c73'],
  ['5', 'Banana', '#f6bf26'], ['6', 'Tangerine', '#f4511e'], ['7', 'Peacock', '#039be5'], ['8', 'Graphite', '#616161'],
  ['9', 'Blueberry', '#3f51b5'], ['10', 'Basil', '#0b8043'], ['11', 'Tomato', '#d50000'],
] as const;
export const colorHex = (id?: string | null) => COLORS.find((c) => c[0] === id)?.[2] ?? '#A39BA0'; // no colour = the calendar's own
export const colorName = (id?: string | null) => COLORS.find((c) => c[0] === id)?.[1] ?? 'Calendar colour';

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
