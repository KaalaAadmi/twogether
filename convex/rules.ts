// Pure pairing rules (PRD: 6-char code, single use, 24 h expiry, 5 wrong attempts/hour).
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 chars: no 0/O/1/I, no modulo bias
export const INVITE_TTL_MS = 24 * 60 * 60_000;
export const MAX_WRONG_PER_HOUR = 5;
export const HOUR_MS = 60 * 60_000;

export function newCode(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

export const normalizeCode = (s: string) => s.trim().toUpperCase();

export function isRedeemable(
  invite: { creatorId: string; expiresAt: number; usedAt?: number } | null,
  userId: string,
  now: number,
): boolean {
  return !!invite && !invite.usedAt && invite.expiresAt > now && invite.creatorId !== userId;
}

// ---------- nickname ----------
// Up to 20 characters, emoji allowed. Counts code points, so one emoji is one character.
export function cleanNickname(s: string): string | null {
  const t = s.trim();
  const n = [...t].length;
  return n >= 1 && n <= 20 ? t : null;
}

// ---------- mood ----------
export const MOODS = ['😊', '🥰', '😴', '😮‍💨', '🤒', '🎉'];

// ---------- device upload key ----------
export const newUploadKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- location uploads (untrusted input from the background task) ----------
export const TRIGGERS = ['heartbeat', 'move', 'refresh', 'live', 'geofence', 'foreground', 'slc', 'visit-arrive', 'visit-depart', 'region-exit'] as const;
export type Trigger = (typeof TRIGGERS)[number];
export type Point = { lat: number; lng: number; accuracyM: number; recordedAt: number; battery?: number; charging?: boolean; trigger?: Trigger; arrivedAt?: number; departedAt?: number };
const MAX_POINTS = 200;
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

// null = malformed body. Individual bad points are dropped, not fatal: one bad fix must not lose the batch.
export function parsePoints(body: unknown, now: number): Point[] | null {
  const raw = (body as { points?: unknown } | null)?.points;
  if (!Array.isArray(raw) || raw.length > MAX_POINTS) return null;
  const out: Point[] = [];
  for (const p of raw as Record<string, unknown>[]) {
    if (!p || !num(p.lat) || !num(p.lng) || !num(p.accuracyM) || !num(p.recordedAt)) continue;
    if (Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180 || p.accuracyM < 0 || p.accuracyM > 100_000) continue;
    if (p.recordedAt > now + 5 * 60_000 || p.recordedAt < now - 7 * 24 * 60 * 60_000) continue;
    const pt: Point = { lat: p.lat, lng: p.lng, accuracyM: p.accuracyM, recordedAt: p.recordedAt };
    if (num(p.battery) && p.battery >= 0 && p.battery <= 100) pt.battery = Math.round(p.battery);
    if (typeof p.charging === 'boolean') pt.charging = p.charging;
    if (TRIGGERS.includes(p.trigger as Trigger)) pt.trigger = p.trigger as Trigger;
    // iOS visit times. One that is in this point's future or older than the longest visit we'd believe is dropped, not the point.
    for (const k of ['arrivedAt', 'departedAt'] as const) {
      const t = p[k];
      if (num(t) && t <= p.recordedAt + 5 * 60_000 && t >= p.recordedAt - 7 * 24 * 60 * 60_000) pt[k] = t;
    }
    out.push(pt);
  }
  return out;
}

// ---------- distance ----------
export function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// ---------- staying put ----------
export const STILL_M = 100;
export type Still = { lat: number; lng: number; since: number };
/**
 * Where the phone has been staying and since when. Each point is compared with the ANCHOR (where the stay began), not the previous
 * point, so a slow walk in small steps still moves on. `points` must be in time order.
 */
export function stillAfter(prev: Still | undefined, points: { lat: number; lng: number; recordedAt: number; trigger?: Trigger; arrivedAt?: number }[]): Still | undefined {
  let s = prev;
  for (const p of points) {
    // iOS knows when a visit began, often minutes before it tells us.
    if (p.trigger === 'visit-arrive' && p.arrivedAt !== undefined) s = { lat: p.lat, lng: p.lng, since: p.arrivedAt };
    else if (!s || haversineM(s, p) > STILL_M) s = { lat: p.lat, lng: p.lng, since: p.recordedAt };
  }
  return s;
}

// ---------- distance notification ----------
export const PING_M = 100;
export const PING_MS = 15 * 60_000;
export type Ping = { distanceM: number; at: number; place: string | null };
/** Wake her phone only when there is something new to show: 100 m of change, 15 min of silence, or a different place name. */
export const shouldPing = (last: Ping | undefined, next: Ping) =>
  !last || Math.abs(next.distanceM - last.distanceM) >= PING_M || next.at - last.at >= PING_MS || next.place !== last.place;

// ---------- "Update" requests ----------
export const REFRESH_GAP_MS = 30_000;
export const REFRESH_PER_HOUR = 20;
/** `sentAt` = when this person's earlier requests were made. The cap keeps Apple from throttling our silent pushes. */
export const refreshAllowed = (sentAt: number[], now: number): 'ok' | 'gap' | 'cap' =>
  sentAt.some((t) => now - t < REFRESH_GAP_MS) ? 'gap' : sentAt.filter((t) => now - t < HOUR_MS).length >= REFRESH_PER_HOUR ? 'cap' : 'ok';

// ---------- arrive / leave ----------
/**
 * The OS reports every region's current state each time regions are registered, not only real crossings.
 * Only a change from a known state is news.
 */
export const isCrossing = (before: string | null | undefined, now: 'enter' | 'exit') => !!before && before !== now;

// ---------- met detection (PRD "Met detection") ----------
export const TOGETHER_M = 150;
export const MIN_SESSION_MS = 20 * 60_000;
export const MERGE_GAP_MS = 60 * 60_000;
// ponytail: the PRD says a quiet point stays "current" until a newer one arrives, with no cap. Capped at 3 h so a dead phone can't extend a visit forever.
export const STILL_CAP_MS = 3 * 60 * 60_000;
// ponytail: "separate homes" = Home centres at least 50 m apart; two Homes on the same address (living together) still count as together.
const SAME_HOME_M = 50;

type Fix = { lat: number; lng: number; accuracyM: number; recordedAt: number };
type Place = { lat: number; lng: number; radiusM: number; isHome: boolean };

export function isTogether(a: Fix, b: Fix, aPlaces: Place[], bPlaces: Place[], now: number): boolean {
  if (now - a.recordedAt > STILL_CAP_MS || now - b.recordedAt > STILL_CAP_MS) return false;
  // ponytail: accuracy radii are capped at 100 m each so one terrible fix can't glue two far-apart points together
  const reach = TOGETHER_M + Math.min(a.accuracyM, 100) + Math.min(b.accuracyM, 100);
  if (haversineM(a, b) > reach) return false;
  const homeA = aPlaces.find((p) => p.isHome && haversineM(p, a) <= p.radiusM);
  const homeB = bPlaces.find((p) => p.isHome && haversineM(p, b) <= p.radiusM);
  if (homeA && homeB && haversineM(homeA, homeB) >= SAME_HOME_M) return false;
  return true;
}

// "Somewhere new together": not near an earlier visit and not inside either person's saved place.
export const NEW_PLACE_M = 300;
export function isNewPlace(at: { lat: number; lng: number }, earlier: { lat?: number; lng?: number }[], places: Place[]): boolean {
  if (places.some((p) => haversineM(p, at) <= Math.max(p.radiusM, NEW_PLACE_M))) return false;
  return !earlier.some((e) => e.lat !== undefined && e.lng !== undefined && haversineM({ lat: e.lat, lng: e.lng }, at) <= NEW_PLACE_M);
}

// A closed session that reappears within 60 min is the same visit.
export const shouldMerge = (prevLastTogetherAt: number, now: number) => now - prevLastTogetherAt < MERGE_GAP_MS;

const dublin = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Dublin', year: 'numeric', month: '2-digit', day: '2-digit' });
export const dublinDate = (ms: number) => dublin.format(ms); // YYYY-MM-DD

// Pure UTC arithmetic, so DST never skips or repeats a date.
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

const HOUR = 60 * 60_000;
// Sessions under 20 min are discarded; each Dublin day a session covers for 20+ min gets +1.
export function metCounts(sessions: { startAt: number; endAt: number }[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of sessions) {
    if (s.endAt - s.startAt < MIN_SESSION_MS) continue;
    const perDay = new Map<string, number>();
    // Dublin midnight is always on a UTC hour boundary, so hour chunks never straddle two days.
    for (let t = s.startAt; t < s.endAt; ) {
      const next = Math.min(s.endAt, (Math.floor(t / HOUR) + 1) * HOUR);
      const d = dublinDate(t);
      perDay.set(d, (perDay.get(d) ?? 0) + next - t);
      t = next;
    }
    for (const [d, ms] of perDay) if (ms >= MIN_SESSION_MS) out.set(d, (out.get(d) ?? 0) + 1);
  }
  return out;
}
// Longest run of consecutive met days in a heat-cell list.
export function bestStreak(cells: number[]): number {
  let best = 0, run = 0;
  for (const n of cells) best = Math.max(best, (run = n > 0 ? run + 1 : 0));
  return best;
}



// ---------- notes ----------
// Note body -> list items: one per non-empty line, each capped at `max` characters.
export const splitLines = (s: string, max: number): string[] => s.split('\n').map((l) => l.trim().slice(0, max)).filter(Boolean);

// Wishlist: a pasted link in the text becomes the item's link. Only http(s), so no javascript: or file: URLs get stored.
export function splitLink(s: string): { text: string; url?: string } {
  const m = s.match(/https?:\/\/\S+/i);
  if (!m) return { text: s.trim() };
  let url: string | undefined;
  try {
    const u = new URL(m[0]);
    if ((u.protocol === 'http:' || u.protocol === 'https:') && u.href.length <= 500) url = u.href;
  } catch {
    // not a URL: keep the text as typed
  }
  if (!url) return { text: s.trim() };
  return { text: s.replace(m[0], '').replace(/\s+/g, ' ').trim() || new URL(url).hostname, url };
}

// YYYY-MM-DD that is a real calendar date.
export const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

// ---------- goals ----------
export const MAX_AMOUNT = 1_000_000_000;
type GoalType = 'amount' | 'checklist' | 'deadline';

// Validated goal fields (keys only when set), or an error message for the user.
export function cleanGoal(a: { goalType: GoalType; title: string; target?: number; unit?: string; dueDate?: string }):
  { title: string; target?: number; unit?: string; dueDate?: string } | string {
  const title = a.title.trim();
  if (!title || title.length > 80) return 'Give the goal a name (up to 80 characters)';
  const out: { title: string; target?: number; unit?: string; dueDate?: string } = { title };
  if (a.dueDate !== undefined) {
    if (!validDate(a.dueDate)) return 'That date is not valid';
    out.dueDate = a.dueDate;
  }
  if (a.goalType === 'deadline' && !out.dueDate) return 'Pick a date';
  if (a.goalType === 'amount') {
    if (a.target === undefined || !Number.isFinite(a.target) || a.target <= 0 || a.target > MAX_AMOUNT) return 'Enter a target amount above 0';
    out.target = a.target;
    const unit = [...(a.unit ?? '').trim()].slice(0, 3).join('');
    if (unit) out.unit = unit;
  }
  return out;
}

const money = new Intl.NumberFormat('en-IE', { maximumFractionDigits: 2 });
const DAY_MS = 86_400_000;

// Progress 0..1 plus a short label. `unit` is a prefix such as a currency sign. Dates are Dublin calendar days.
export function goalProgress(
  g: { goalType: GoalType; target?: number | null; unit?: string | null; dueDate?: string | null; createdAt: number },
  s: { sum: number; done: number; total: number },
  now: number,
): { p: number; label: string } {
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  if (g.goalType === 'amount') {
    const u = g.unit ?? '';
    return { p: g.target ? clamp(s.sum / g.target) : 0, label: `${u}${money.format(s.sum)} of ${u}${money.format(g.target ?? 0)}` };
  }
  if (g.goalType === 'checklist') return { p: s.total ? s.done / s.total : 0, label: `${s.done} of ${s.total} tasks` };
  const today = Date.parse(dublinDate(now));
  const due = Date.parse(g.dueDate ?? dublinDate(now));
  const start = Date.parse(dublinDate(g.createdAt));
  const days = Math.round((due - today) / DAY_MS);
  const label = days < 0 ? 'Overdue' : days === 0 ? 'Due today' : days < 14 ? `${days} day${days === 1 ? '' : 's'} left` : `${Math.floor(days / 7)} weeks left`;
  return { p: due > start ? clamp((today - start) / (due - start)) : 1, label };
}

// ---------- Google Calendar mapping ----------
export const EVENT_COLORS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];
const MAX_EVENT_MS = 31 * 86_400_000;

// Validated Google event body (Google's all-day `end` is exclusive), or an error message for the user.
export function cleanEvent(
  a: { title: string; allDay: boolean; start: string; end: string; location?: string; colorId?: string },
  createdBy: string,
): { summary: string; location?: string; colorId?: string; start: object; end: object; extendedProperties: object } | string {
  const summary = a.title.trim();
  if (!summary || summary.length > 200) return 'Give the event a title (up to 200 characters)';
  const location = a.location?.trim();
  if (location && location.length > 200) return 'Location is too long';
  if (a.colorId !== undefined && !EVENT_COLORS.includes(a.colorId)) return 'Pick one of the colours';
  let start: object, end: object;
  if (a.allDay) {
    if (!validDate(a.start) || !validDate(a.end) || a.end <= a.start) return 'End must be after the start';
    if (Date.parse(a.end) - Date.parse(a.start) > MAX_EVENT_MS) return 'Events can span at most a month';
    start = { date: a.start };
    end = { date: a.end };
  } else {
    const s = Date.parse(a.start), e = Date.parse(a.end);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 'End must be after the start';
    if (e - s > MAX_EVENT_MS) return 'Events can span at most a month';
    start = { dateTime: new Date(s).toISOString() };
    end = { dateTime: new Date(e).toISOString() };
  }
  return {
    summary, start, end,
    ...(location && { location }),
    ...(a.colorId && { colorId: a.colorId }),
    extendedProperties: { shared: { createdBy, kind: 'event' } },
  };
}

type GItem = {
  id?: string; etag?: string; status?: string; summary?: string; location?: string; colorId?: string;
  start?: { date?: string; dateTime?: string }; end?: { date?: string; dateTime?: string };
  extendedProperties?: { shared?: { createdBy?: string; kind?: string } };
};
export type EventRow = {
  googleEventId: string; etag: string; title: string; start: string; end: string; allDay: boolean;
  colorId?: string; location?: string; createdBy?: string; kind?: string; status: string;
};

// Google event -> cache row. null = cancelled (delete it) or unusable. Timed events are stored as UTC ISO, all-day as dates.
export function rowFromGoogle(g: GItem): EventRow | null {
  if (!g.id || g.status === 'cancelled') return null;
  const allDay = !!g.start?.date;
  const norm = (x?: { date?: string; dateTime?: string }) => (allDay ? x?.date : x?.dateTime && !Number.isNaN(Date.parse(x.dateTime)) ? new Date(x.dateTime).toISOString() : undefined);
  const start = norm(g.start), end = norm(g.end);
  if (!start || !end) return null;
  const sh = g.extendedProperties?.shared;
  return {
    googleEventId: g.id, etag: g.etag ?? '', title: (g.summary ?? '').slice(0, 200) || '(No title)', start, end, allDay, status: 'confirmed',
    ...(g.colorId && EVENT_COLORS.includes(g.colorId) && { colorId: g.colorId }),
    ...(g.location && { location: g.location.slice(0, 200) }),
    ...(sh?.createdBy && { createdBy: sh.createdBy }),
    ...(sh?.kind && { kind: sh.kind }),
  };
}

// ---------- milestones ----------
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);

// Validated milestone fields, or an error message for the user.
export function cleanMilestone(a: { title: string; date: string }): { title: string; date: string } | string {
  const title = a.title.trim();
  if (!title || [...title].length > 60) return 'Give it a name (up to 60 characters)';
  if (!validDate(a.date) || a.date < '1900-01-01' || a.date > '2200-12-31') return 'That date is not valid';
  return { title, date: a.date };
}

// Countdown pushes go out a week before, the day before and on the day. Null = nothing to send.
export const countdownText = (days: number, title: string) =>
  days === 0 ? `Today: ${title}` : days === 1 || days === 7 ? `${days} day${days === 1 ? '' : 's'} to ${title}` : null;

// Next time this date falls on or after `today` (YYYY-MM-DD), or null if a one-off has passed. 29 Feb lands on 28 Feb in other years.
export function nextOccurrence(date: string, yearly: boolean, today: string): { date: string; days: number } | null {
  let next = date;
  if (yearly) {
    const [, m, d] = date.split('-').map(Number);
    const at = (y: number) => { const c = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return validDate(c) ? c : `${y}-02-28`; };
    const y = Number(today.slice(0, 4));
    next = at(y) >= today ? at(y) : at(y + 1);
    if (next < date) next = date; // a future first anniversary
  }
  return next < today ? null : { date: next, days: daysBetween(today, next) };
}

// Google all-day event for a milestone or goal deadline. `recurrence` is left out unless yearly (callers PATCH with null to clear it).
export function allDayBody(a: { title: string; date: string; yearly?: boolean; kind: 'milestone' | 'goal'; createdBy?: string; colorId?: string }) {
  return {
    summary: a.title, start: { date: a.date }, end: { date: addDays(a.date, 1) },
    ...(a.yearly && { recurrence: ['RRULE:FREQ=YEARLY'] }),
    ...(a.colorId && { colorId: a.colorId }),
    extendedProperties: { shared: { ...(a.createdBy && { createdBy: a.createdBy }), kind: a.kind } },
  };
}

// Pink graph: 53 Monday-first week columns ending this week; days after `today` are null.
export function heatGrid(today: string): (string | null)[][] {
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const first = addDays(today, -dow - 52 * 7);
  return Array.from({ length: 53 }, (_, w) => Array.from({ length: 7 }, (_, d) => { const x = addDays(first, w * 7 + d); return x > today ? null : x; }));
}
export const pinkShade = (n: number) => Math.min(4, Math.max(0, n));

// Moments. Keys are `<coupleId>/<uuid>.jpg` (+ `-t.jpg` thumbnail); a client may only attach keys under its own couple.
export const REACTIONS = ['🔥', '❤️', '😍', '😂', '👍'];
export const VERDICTS = ['wear', 'tweak', 'change'];
export const keyOk = (coupleId: string, key: string, thumb: boolean) =>
  key.startsWith(`${coupleId}/`) && new RegExp(`^[0-9a-f-]{36}${thumb ? '-t' : ''}\\.jpg$`).test(key.slice(coupleId.length + 1));
export function cleanMoment(
  coupleId: string,
  a: { type: 'outfit' | 'food' | 'general'; caption?: string; placeName?: string; mediaKeys: string[]; thumbKeys: string[] },
): { caption?: string; placeName?: string } | string {
  const max = a.type === 'outfit' ? 2 : 1; // two photos = "this or that"
  if (a.mediaKeys.length < 1 || a.mediaKeys.length > max || a.thumbKeys.length !== a.mediaKeys.length) return `Add ${max === 2 ? '1 or 2 photos' : 'a photo'}`;
  if (!a.mediaKeys.every((k) => keyOk(coupleId, k, false)) || !a.thumbKeys.every((k) => keyOk(coupleId, k, true))) return 'Bad photo';
  const caption = a.caption?.trim().slice(0, 280), placeName = a.placeName?.trim().slice(0, 80);
  return { ...(caption && { caption }), ...(placeName && { placeName }) };
}

// A widget post: a photo or doodle (one uploaded picture) or a short note. Never both.
export function cleanPost(coupleId: string, a: { kind: 'photo' | 'note' | 'doodle'; text?: string; mediaKey?: string }): { text?: string; mediaKey?: string } | string {
  if (a.kind === 'note') {
    const text = a.text?.trim() ?? '';
    return !text || [...text].length > 140 || a.mediaKey ? 'A note is 1 to 140 characters' : { text };
  }
  return a.mediaKey && keyOk(coupleId, a.mediaKey, false) ? { mediaKey: a.mediaKey } : 'Bad picture';
}

// ---------- period sharing ----------
export type Period = { startDate: string; endDate: string; flow?: string };
const FLOW = ['', 'light', 'medium', 'heavy']; // Health Connect's 0 (unknown) to 3

/** Periods with the heaviest flow logged on any of their days. */
export function periodsFrom(periods: { startDate: string; endDate: string }[], flows: { date: string; flow: number }[]): Period[] {
  return periods.map((p) => {
    const most = FLOW[Math.max(0, ...flows.filter((f) => f.date >= p.startDate && f.date <= p.endDate).map((f) => f.flow))];
    return { ...p, ...(most && { flow: most }) };
  });
}
/** What the server keeps from an upload: real dates, oldest first, flow only when it is being shared. */
export function cleanPeriods(rows: Period[], keepFlow: boolean): Period[] {
  return rows
    .filter((p) => validDate(p.startDate) && validDate(p.endDate) && p.endDate >= p.startDate)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(-30)
    .map((p) => ({ startDate: p.startDate, endDate: p.endDate, ...(keepFlow && FLOW.includes(p.flow ?? '') && p.flow && { flow: p.flow }) }));
}
/** Next start from the average of her last six cycles. Gaps outside 15-60 days are missed or doubled entries. Null with no full cycle yet. */
export function predictPeriod(starts: string[]): string | null {
  const s = [...starts].sort();
  const gaps = s.slice(1).map((d, i) => Math.round((Date.parse(d) - Date.parse(s[i])) / 86_400_000)).filter((n) => n >= 15 && n <= 60).slice(-6);
  return gaps.length ? addDays(s[s.length - 1], Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length)) : null;
}

// Note card colours (pastels from the mockup). Stored as the hex; anything not in this list is refused.
export const NOTE_COLORS = ['#FFF1CF', '#E7EBFC', '#FBE4E8', '#DDF1E5', '#F1E4F7', '#FFE5D6'];

// Memories
export function cleanMemory(a: { title: string; caption?: string }): { title: string; caption?: string } | string {
  const title = a.title.trim().slice(0, 80), caption = a.caption?.trim().slice(0, 280);
  return title ? { title, ...(caption && { caption }) } : 'Give it a title';
}
export const thumbKey = (key: string) => key.replace(/\.jpg$/, '-t.jpg');

// ---------- live sharing ----------
export const LIVE_TIMED_MIN = [15, 60];
export const LIVE_CAP_MS = 4 * 60 * 60_000; // "until I arrive" stops by itself after this, so a forgotten share can't run for ever
/** When a share ends: timed ones at their length, "on my way" at the cap. null = not a valid request. */
export function liveEndsAt(mode: 'timed' | 'onMyWay', minutes: number | undefined, now: number): number | null {
  if (mode === 'onMyWay') return now + LIVE_CAP_MS;
  return minutes !== undefined && LIVE_TIMED_MIN.includes(minutes) ? now + minutes * 60_000 : null;
}
/** Whole minutes to go, from the speed over the last two fixes (walking pace at the slowest, 40 m/s at the fastest). */
export const etaMin = (distanceM: number, speedMs: number) => Math.max(1, Math.round(distanceM / Math.min(40, Math.max(1.4, speedMs)) / 60));
export const arrived = (distanceM: number, radiusM: number) => distanceM <= radiusM;

/** Text for the partner's "on my way" notification (Android Now Bar / Live Update). Built on the server so the phone just shows it. */
export function liveCard(a: { name: string; dest: string; distanceM: number; etaMin: number | null; done: boolean; progress: number }) {
  const km = a.distanceM < 1000 ? `${Math.round(a.distanceM / 10) * 10} m` : `${(a.distanceM / 1000).toFixed(a.distanceM < 10_000 ? 1 : 0)} km`;
  if (a.done) return { title: `${a.name} has arrived`, text: a.dest, short: 'Here', progress: 100, done: true };
  return {
    title: `${a.name} is on the way`,
    text: [km, a.etaMin ? `about ${a.etaMin} min` : '', a.dest && `to ${a.dest}`].filter(Boolean).join(' · '),
    short: a.etaMin ? `${a.etaMin} min` : km,
    progress: Math.round(Math.min(1, Math.max(0, a.progress)) * 100),
    done: false,
  };
}

// Bedtime stories are text to read; a recording of one is `<coupleId>/<uuid>.m4a` in R2.
export const GEN_PER_DAY = 5;       // AI stories per couple per day: stops a stuck button from running up the LLM bill
export const MAX_RECORD_S = 20 * 60;
export const audioKeyOk = (coupleId: string, key: string) =>
  key.startsWith(`${coupleId}/`) && /^[0-9a-f-]{36}\.m4a$/.test(key.slice(coupleId.length + 1));
/** A recording's length, capped; null when nothing usable was recorded. */
export const cleanDurationMs = (ms: number) => (Number.isFinite(ms) && ms >= 1000 ? Math.min(MAX_RECORD_S * 1000, Math.round(ms)) : null);
/** Reading-aloud time at a calm 150 words a minute. */
export const readSeconds = (text: string) => Math.round((text.trim().split(/\s+/).length / 150) * 60);
export function storyPrompt(a: { names: string[]; memories: string[] }, json = false) {
  const [x, y] = a.names;
  const mem = a.memories.length ? `Real things from their life you may weave in gently: ${a.memories.join('; ')}.` : '';
  return `Write a calm bedtime story for a couple, ${x} and ${y}, to fall asleep to. Make them the two main characters, warm and gently funny. ${mem} Family-friendly only: no violence, no romance beyond hand-holding and hugs. Slow pace, soft imagery, about 900 words, ending peacefully with the characters drifting off to sleep. ${json
    ? 'Reply with JSON only: {"title":"...","text":"the story as plain paragraphs"}. No markdown, no notes.'
    : 'Reply with the title alone on the first line, then a blank line, then the story as plain paragraphs: no markdown, no notes.'}`;
}
/** Splits the model's reply into title + body; null when it isn't usable. */
export function parseStory(raw: string): { title: string; text: string } | null {
  const [first, ...rest] = raw.trim().split('\n');
  const title = first.replace(/^[#*\s"]+|[#*\s"]+$/g, '').slice(0, 80), text = rest.join('\n').trim();
  return title && text.length > 200 ? { title, text: text.slice(0, 8000) } : null;
}
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
