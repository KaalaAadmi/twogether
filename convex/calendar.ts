import { ConvexError, v } from 'convex/values';
import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { action, internalAction, internalMutation, internalQuery, mutation, query } from './_generated/server';
import { cleanEvent, EVENT_COLORS, rowFromGoogle, type EventRow } from './rules';
import { memberOf, requireUser } from './users';

// Next upcoming event from the cached shared calendar, or null (also null until Google sync exists).
export const next = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) return null;
    const now = new Date().toISOString();
    // ISO strings sort chronologically; date-only (all-day) values sort before any time on that day.
    const rows = await ctx.db
      .query('calendarEvents')
      .withIndex('by_couple_start', (q) => q.eq('coupleId', member.coupleId).gte('start', now.slice(0, 10)))
      .take(30);
    const e = rows.find((r) => r.status !== 'cancelled' && (r.allDay ? r.end > now.slice(0, 10) : r.end > now));
    return e ? { title: e.title, start: e.start, allDay: e.allDay, colorId: e.colorId ?? null } : null;
  },
});

// Events overlapping [from, to) (YYYY-MM-DD strings, UTC). Events starting up to 31 days earlier can still span in.
export const range = query({
  args: { from: v.string(), to: v.string() },
  handler: async (ctx, { from, to }) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return [];
    const early = new Date(Date.parse(from) - 31 * 86_400_000).toISOString().slice(0, 10);
    const rows = await ctx.db
      .query('calendarEvents')
      .withIndex('by_couple_start', (q) => q.eq('coupleId', member.coupleId).gte('start', early).lt('start', to))
      .take(500);
    return rows.filter((r) => r.end > from);
  },
});

export const event = query({
  args: { googleEventId: v.string() },
  handler: async (ctx, { googleEventId }) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) return null;
    const e = await ctx.db.query('calendarEvents').withIndex('by_google_id', (q) => q.eq('googleEventId', googleEventId)).first();
    if (!e || e.coupleId !== member.coupleId) return null;
    const by = e.createdByUserId ? await ctx.db.get(e.createdByUserId) : null;
    return { ...e, createdByName: by?.name ?? null, mine: e.createdByUserId === user._id };
  },
});

// ---------- Google plumbing ----------
const API = 'https://www.googleapis.com/calendar/v3';
const RECONNECT = 'Allow access to Google Calendar.';

export class GoogleError extends Error {
  constructor(readonly status: number) { super(`Google ${status}`); }
}

// Google access token for a Clerk user. Needs CLERK_SECRET_KEY plus Calendar scopes on Clerk's Google connection.
export async function googleToken(clerkId: string): Promise<string> {
  const key = process.env.CLERK_SECRET_KEY;
  if (!key) throw new ConvexError('Calendar is not set up on the server yet.');
  const r = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(clerkId)}/oauth_access_tokens/google`, { headers: { Authorization: `Bearer ${key}` } });
  if (!r.ok) throw new ConvexError(RECONNECT);
  const j = (await r.json().catch(() => null)) as { token?: string; scopes?: string[] }[] | { data?: { token?: string; scopes?: string[] }[] } | null;
  const t = (Array.isArray(j) ? j : j?.data)?.[0];
  if (!t?.token || !t.scopes?.some((s) => s.includes('calendar'))) throw new ConvexError(RECONNECT);
  return t.token;
}

export async function g<T>(token: string, path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const r = await fetch(API + path, {
    method: init?.method ?? 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(init?.body !== undefined && { body: JSON.stringify(init.body) }),
  });
  if (!r.ok) throw new GoogleError(r.status);
  return (r.status === 204 ? null : await r.json()) as T;
}

// Turns a Google failure into something the person can act on; 401/403 means the grant is missing or revoked.
export function friendly(e: unknown): never {
  if (e instanceof ConvexError) throw e;
  if (e instanceof GoogleError) {
    if (e.status === 401 || e.status === 403) throw new ConvexError(RECONNECT);
    if (e.status === 404 || e.status === 410) throw new ConvexError('That event no longer exists.');
  }
  throw new ConvexError("Couldn't reach Google Calendar. Try again.");
}

const evalue = v.object({
  googleEventId: v.string(), etag: v.string(), title: v.string(), start: v.string(), end: v.string(), allDay: v.boolean(),
  colorId: v.optional(v.string()), location: v.optional(v.string()), createdBy: v.optional(v.string()), kind: v.optional(v.string()), status: v.string(),
});

type Who = { userId: Id<'users'>; clerkId: string; coupleId: Id<'couples'>; calendarId?: string; defaultColorId?: string };

export const who = internalQuery({
  args: { clerkId: v.string() },
  handler: async (ctx, { clerkId }): Promise<Who | null> => {
    const user = await ctx.db.query('users').withIndex('by_clerk', (q) => q.eq('clerkId', clerkId)).unique();
    const member = user && (await memberOf(ctx, user._id));
    const couple = member && (await ctx.db.get(member.coupleId));
    if (!user || !member || !couple) return null;
    return { userId: user._id, clerkId, coupleId: couple._id, calendarId: couple.calendarId, defaultColorId: member.defaultColorId };
  },
});

export async function me(ctx: { auth: { getUserIdentity(): Promise<{ subject: string } | null> }; runQuery: (f: typeof internal.calendar.who, a: { clerkId: string }) => Promise<Who | null> }): Promise<Who> {
  const id = await ctx.auth.getUserIdentity();
  const w = id && (await ctx.runQuery(internal.calendar.who, { clerkId: id.subject }));
  if (!w) throw new ConvexError('Sign in and pair first.');
  return w;
}

export const syncCtx = internalQuery({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }) => {
    const c = await ctx.db.get(coupleId);
    const owner = c?.calendarOwner && (await ctx.db.get(c.calendarOwner));
    if (!c?.calendarId || !owner) return null;
    return { calendarId: c.calendarId, syncToken: c.calendarSyncToken, color: c.calendarColor ?? null, clerkId: owner.clerkId, watch: c.calendarWatch ?? null };
  },
});

// Applies one pull from Google. `full` replaces the whole cache; otherwise rows upsert and `deletes` are removed.
export const apply = internalMutation({
  args: { coupleId: v.id('couples'), rows: v.array(evalue), deletes: v.array(v.string()), full: v.boolean(), syncToken: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const now = Date.now();
    if (a.full) {
      for (const e of await ctx.db.query('calendarEvents').withIndex('by_couple_start', (q) => q.eq('coupleId', a.coupleId)).take(4000)) await ctx.db.delete(e._id);
    }
    for (const id of a.deletes) {
      const e = await ctx.db.query('calendarEvents').withIndex('by_google_id', (q) => q.eq('googleEventId', id)).first();
      if (e && e.coupleId === a.coupleId) await ctx.db.delete(e._id);
    }
    for (const { createdBy, ...r } of a.rows) {
      const doc = { ...r, coupleId: a.coupleId, updatedAt: now, ...(createdBy && ctx.db.normalizeId('users', createdBy) && { createdByUserId: ctx.db.normalizeId('users', createdBy)! }) };
      const old = await ctx.db.query('calendarEvents').withIndex('by_google_id', (q) => q.eq('googleEventId', r.googleEventId)).first();
      if (old && old.coupleId === a.coupleId) await ctx.db.replace(old._id, doc);
      else if (!old) await ctx.db.insert('calendarEvents', doc);
    }
    if (a.syncToken) await ctx.db.patch(a.coupleId, { calendarSyncToken: a.syncToken });
  },
});

type Page = { items?: (Parameters<typeof rowFromGoogle>[0] & { id?: string; status?: string })[]; nextPageToken?: string; nextSyncToken?: string };

const CHUNK = 400; // rows per mutation: one Convex mutation can only write a few thousand documents

async function pull(ctx: { runMutation: (f: typeof internal.calendar.apply, a: { coupleId: Id<'couples'>; rows: EventRow[]; deletes: string[]; full: boolean; syncToken?: string }) => Promise<null> }, coupleId: Id<'couples'>, calendarId: string, token: string, syncToken?: string) {
  const rows: EventRow[] = [], deletes: string[] = [];
  let pageToken: string | undefined, nextSyncToken: string | undefined;
  // ponytail: first sync reads 2 years back to 400 days ahead, at most 20 pages (5,000 events); later changes still arrive incrementally.
  const base = syncToken
    ? `syncToken=${encodeURIComponent(syncToken)}`
    : `timeMin=${encodeURIComponent(new Date(Date.now() - 730 * 86_400_000).toISOString())}&timeMax=${encodeURIComponent(new Date(Date.now() + 400 * 86_400_000).toISOString())}`;
  for (let i = 0; i < 20; i++) {
    const page = await g<Page>(token, `/calendars/${encodeURIComponent(calendarId)}/events?singleEvents=true&maxResults=250&${base}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`);
    for (const it of page.items ?? []) {
      const row = rowFromGoogle(it);
      if (row) rows.push(row);
      else if (it.id) deletes.push(it.id);
    }
    pageToken = page.nextPageToken;
    nextSyncToken = page.nextSyncToken;
    if (!pageToken) break;
  }
  // The first chunk of a full pull clears the cache; the sync token is saved only with the last chunk, so a failure part-way retries from scratch.
  for (let at = 0; at === 0 || at < rows.length; at += CHUNK) {
    const last = at + CHUNK >= rows.length;
    await ctx.runMutation(internal.calendar.apply, {
      coupleId, rows: rows.slice(at, at + CHUNK), deletes: at === 0 ? deletes : [], full: !syncToken && at === 0,
      ...(last && nextSyncToken && { syncToken: nextSyncToken }),
    });
  }
}

export const sync = internalAction({
  args: { coupleId: v.id('couples'), full: v.optional(v.boolean()) },
  handler: async (ctx, { coupleId, full }): Promise<void> => {
    const c = await ctx.runQuery(internal.calendar.syncCtx, { coupleId });
    if (!c) return;
    const token = await googleToken(c.clerkId);
    const syncToken = full ? undefined : c.syncToken;
    // The calendar's own colour: filled in for calendars connected before it was stored, re-read on each full resync.
    if (full || !c.color) {
      const own = await g<{ backgroundColor?: string }>(token, `/users/me/calendarList/${encodeURIComponent(c.calendarId)}`).catch(() => null);
      if (own?.backgroundColor) await ctx.runMutation(internal.calendar.setCalendarColor, { coupleId, color: own.backgroundColor });
    }
    try {
      await pull(ctx, coupleId, c.calendarId, token, syncToken);
    } catch (e) {
      if (e instanceof GoogleError && e.status === 410 && syncToken) await pull(ctx, coupleId, c.calendarId, token); // sync token expired: full resync
      else throw e;
    }
  },
});

export const setWatch = internalMutation({
  args: { coupleId: v.id('couples'), watch: v.object({ channelId: v.string(), resourceId: v.string(), token: v.string(), expiresAt: v.number() }) },
  handler: async (ctx, { coupleId, watch }) => { await ctx.db.patch(coupleId, { calendarWatch: watch }); },
});

// Opens a new push channel, then closes the old one, so no ping is missed in between.
export const startWatch = internalAction({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }): Promise<void> => {
    const c = await ctx.runQuery(internal.calendar.syncCtx, { coupleId });
    const site = process.env.CONVEX_SITE_URL;
    if (!c || !site) return;
    const token = await googleToken(c.clerkId);
    const channelId = crypto.randomUUID(), secret = crypto.randomUUID() + crypto.randomUUID();
    const r = await g<{ resourceId: string; expiration?: string }>(token, `/calendars/${encodeURIComponent(c.calendarId)}/events/watch`, {
      method: 'POST', body: { id: channelId, type: 'web_hook', address: `${site}/calendar-webhook`, token: secret },
    });
    await ctx.runMutation(internal.calendar.setWatch, { coupleId, watch: { channelId, resourceId: r.resourceId, token: secret, expiresAt: Number(r.expiration) || Date.now() + 6 * 86_400_000 } });
    if (c.watch) await g(token, '/channels/stop', { method: 'POST', body: { id: c.watch.channelId, resourceId: c.watch.resourceId } }).catch(() => {});
  },
});

// Webhook entry: checks the channel token Google echoes back, then pulls the changes.
export const ping = internalMutation({
  args: { channelId: v.string(), token: v.string() },
  handler: async (ctx, a) => {
    const c = await ctx.db.query('couples').withIndex('by_channel', (q) => q.eq('calendarWatch.channelId', a.channelId)).unique();
    if (!c?.calendarWatch || c.calendarWatch.token !== a.token) return false;
    await ctx.scheduler.runAfter(0, internal.calendar.sync, { coupleId: c._id });
    return true;
  },
});

export const active = internalQuery({
  args: {},
  handler: async (ctx) => (await ctx.db.query('couples').take(20)).filter((c) => c.calendarId).map((c) => ({ id: c._id, expiresAt: c.calendarWatch?.expiresAt ?? 0 })),
});

// Hourly safety net: pull changes even if a ping was lost, renew the channel in its last day, and push any milestone / goal deadline not yet in Google.
// The 03:00 UTC run is a full resync: incremental syncs never add new instances of yearly events, so the 400-day window must be re-read now and then.
export const maintain = internalAction({
  args: {},
  handler: async (ctx): Promise<void> => {
    for (const c of await ctx.runQuery(internal.calendar.active, {})) {
      await ctx.runAction(internal.calendar.sync, { coupleId: c.id, full: new Date().getUTCHours() === 3 }).catch((e) => console.log('calendar sync failed', String(e)));
      await ctx.runAction(internal.milestones.publish, { coupleId: c.id }).catch((e) => console.log('milestone publish failed', String(e)));
      if (c.expiresAt - Date.now() < 24 * 3_600_000) await ctx.runAction(internal.calendar.startWatch, { coupleId: c.id }).catch((e) => console.log('calendar watch failed', String(e)));
    }
  },
});

// ---------- called from the app ----------
export const calendars = action({
  args: {},
  handler: async (ctx): Promise<{ id: string; name: string; color: string }[]> => {
    const w = await me(ctx);
    try {
      const l = await g<{ items?: { id: string; summary?: string; summaryOverride?: string; backgroundColor?: string; accessRole?: string }[] }>(await googleToken(w.clerkId), '/users/me/calendarList?minAccessRole=writer');
      return (l.items ?? []).map((c) => ({ id: c.id, name: c.summaryOverride ?? c.summary ?? c.id, color: c.backgroundColor ?? '#616161' }));
    } catch (e) { return friendly(e); }
  },
});

export const setCalendarColor = internalMutation({
  args: { coupleId: v.id('couples'), color: v.string() },
  handler: async (ctx, { coupleId, color }) => { await ctx.db.patch(coupleId, { calendarColor: color }); },
});

export const setCalendar = internalMutation({
  args: { coupleId: v.id('couples'), calendarId: v.string(), name: v.string(), color: v.string(), ownerId: v.id('users') },
  handler: async (ctx, a) => {
    await ctx.db.patch(a.coupleId, { calendarId: a.calendarId, calendarName: a.name, calendarColor: a.color, calendarOwner: a.ownerId, calendarSyncToken: undefined, calendarWatch: undefined });
    await ctx.scheduler.runAfter(0, internal.milestones.forget, { coupleId: a.coupleId }); // their Google events live in the old calendar
  },
});

export const choose = action({
  args: { calendarId: v.string() },
  handler: async (ctx, { calendarId }): Promise<void> => {
    const w = await me(ctx);
    const list = await ctx.runAction(api.calendar.calendars, {});
    const cal = list.find((c) => c.id === calendarId);
    if (!cal) throw new ConvexError('That calendar is not available to you.');
    await ctx.runMutation(internal.calendar.setCalendar, { coupleId: w.coupleId, calendarId, name: cal.name.slice(0, 80), color: cal.color, ownerId: w.userId });
    // Events first: if opening the live-update channel fails, they still show now (the hourly job retries the channel).
    try { await ctx.runAction(internal.calendar.sync, { coupleId: w.coupleId, full: true }); } catch (e) { friendly(e); }
    await ctx.runAction(internal.calendar.startWatch, { coupleId: w.coupleId }).catch((e) => console.log('calendar watch failed', String(e)));
  },
});

const eventArgs = { title: v.string(), allDay: v.boolean(), start: v.string(), end: v.string(), location: v.optional(v.string()), colorId: v.optional(v.string()) };

export const save = action({
  args: { googleEventId: v.optional(v.string()), ...eventArgs },
  handler: async (ctx, { googleEventId, ...a }): Promise<string> => {
    const w = await me(ctx);
    if (!w.calendarId) throw new ConvexError('Pick a shared calendar first.');
    const body = cleanEvent({ ...a, colorId: a.colorId ?? w.defaultColorId }, w.userId);
    if (typeof body === 'string') throw new ConvexError(body);
    try {
      const path = `/calendars/${encodeURIComponent(w.calendarId)}/events${googleEventId ? `/${encodeURIComponent(googleEventId)}` : ''}`;
      // Patch can't clear a field by omission, so send explicit nulls for the optional ones.
      const out = await g<Parameters<typeof rowFromGoogle>[0]>(await googleToken(w.clerkId), path, {
        method: googleEventId ? 'PATCH' : 'POST', body: googleEventId ? { location: null, ...body } : body,
      });
      const row = rowFromGoogle(out);
      if (row) await ctx.runMutation(internal.calendar.apply, { coupleId: w.coupleId, rows: [row], deletes: [], full: false });
      return row?.googleEventId ?? '';
    } catch (e) { return friendly(e); }
  },
});

export const remove = action({
  args: { googleEventId: v.string() },
  handler: async (ctx, { googleEventId }): Promise<void> => {
    const w = await me(ctx);
    if (!w.calendarId) return;
    try {
      await g(await googleToken(w.clerkId), `/calendars/${encodeURIComponent(w.calendarId)}/events/${encodeURIComponent(googleEventId)}`, { method: 'DELETE' });
    } catch (e) {
      if (!(e instanceof GoogleError && (e.status === 404 || e.status === 410))) return friendly(e); // already gone is fine
    }
    await ctx.runMutation(internal.calendar.apply, { coupleId: w.coupleId, rows: [], deletes: [googleEventId], full: false });
  },
});

export const setColor = mutation({
  args: { colorId: v.string() },
  handler: async (ctx, { colorId }) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member || !EVENT_COLORS.includes(colorId)) throw new ConvexError('Pick one of the colours');
    await ctx.db.patch(member._id, { defaultColorId: colorId });
  },
});
