import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalMutation, mutation, query, type MutationCtx } from './_generated/server';
import type { Id } from './_generated/dataModel';
import { addDays, dublinDate, isNewPlace, isTogether, metCounts, MIN_SESSION_MS, shouldMerge, validDate } from './rules';
import { memberOf, requireUser } from './users';

const DAY = 24 * 60 * 60_000;

// Every 5 min (crons.ts). Opens, extends, reopens or closes the couple's together session, then refreshes metDays.
export const tick = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const couples = await ctx.db.query('couples').collect();
    for (const c of couples.filter((c) => c.status === 'active')) await tickCouple(ctx, c._id, now);
  },
});

async function tickCouple(ctx: MutationCtx, coupleId: Id<'couples'>, now: number) {
  const rows = await ctx.db.query('latestLocations').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).collect();
  if (rows.length !== 2) return;
  const [a, b] = rows;
  const placesOf = (userId: Id<'users'>) => ctx.db.query('places').withIndex('by_user', (q) => q.eq('userId', userId)).collect();
  const [pa, pb] = [await placesOf(a.userId), await placesOf(b.userId)];
  const together = isTogether(a, b, pa, pb, now);
  const mid = { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 }; // fine at a 150 m scale

  const [latest] = await ctx.db.query('togetherSessions').withIndex('by_couple_start', (q) => q.eq('coupleId', coupleId)).order('desc').take(1);
  const open = latest && latest.endAt === undefined ? latest : undefined;

  let touched = latest;
  if (together) {
    if (open) {
      await ctx.db.patch(open._id, { lastTogetherAt: now });
      if (open.prompt === undefined && now - open.startAt >= MIN_SESSION_MS) {
        // 20 minutes in: if it's somewhere you've never been together, offer to save it (once per visit).
        const earlier = await ctx.db.query('togetherSessions').withIndex('by_couple_start', (q) => q.eq('coupleId', coupleId)).order('desc').take(200);
        const at = { lat: open.lat ?? mid.lat, lng: open.lng ?? mid.lng };
        if (isNewPlace(at, earlier.filter((x) => x._id !== open._id), [...pa, ...pb])) {
          await ctx.db.patch(open._id, { prompt: 'pending', lat: at.lat, lng: at.lng });
          await ctx.scheduler.runAfter(0, internal.memories.promptPush, { coupleId });
        } else await ctx.db.patch(open._id, { prompt: 'done' });
      }
    } else if (latest && shouldMerge(latest.lastTogetherAt, now)) {
      await ctx.db.patch(latest._id, { endAt: undefined, lastTogetherAt: now }); // same visit
    } else {
      const id = await ctx.db.insert('togetherSessions', { coupleId, startAt: now, lastTogetherAt: now, ...mid });
      touched = (await ctx.db.get(id))!;
    }
  } else if (open) {
    await ctx.db.patch(open._id, { endAt: open.lastTogetherAt });
  } else {
    return; // apart and nothing open: nothing changed
  }
  if (touched) await refreshDays(ctx, coupleId, touched._id, now);
}

// Recomputes the auto count for every Dublin day the session touches. Manual rows always win.
async function refreshDays(ctx: MutationCtx, coupleId: Id<'couples'>, sessionId: Id<'togetherSessions'>, now: number) {
  const s = (await ctx.db.get(sessionId))!;
  const sessions = await ctx.db
    .query('togetherSessions')
    .withIndex('by_couple_start', (q) => q.eq('coupleId', coupleId).gte('startAt', s.startAt - 2 * DAY))
    .collect();
  // An open session counts as far as it has been confirmed together.
  const counts = metCounts(sessions.map((x) => ({ startAt: x.startAt, endAt: x.endAt ?? x.lastTogetherAt })));
  const last = dublinDate(s.endAt ?? Math.max(s.lastTogetherAt, now));
  for (let d = dublinDate(s.startAt); d <= last; d = addDays(d, 1)) {
    const row = await ctx.db.query('metDays').withIndex('by_couple_date', (q) => q.eq('coupleId', coupleId).eq('date', d)).unique();
    if (row?.source === 'manual') continue;
    const count = counts.get(d) ?? 0;
    if (row && count === 0) await ctx.db.delete(row._id);
    else if (row) await ctx.db.patch(row._id, { count });
    else if (count > 0) await ctx.db.insert('metDays', { coupleId, date: d, count, source: 'auto' });
  }
}

const WEEKS = 26;

// Last 26 weeks as one intensity (0-4) per day, oldest first, plus this year's total. Dates are Dublin days.
export const summary = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) return null;
    const today = dublinDate(Date.now());
    const from = addDays(today, -(WEEKS * 7 - 1));
    const yearStart = `${today.slice(0, 4)}-01-01`;
    const rows = await ctx.db
      .query('metDays')
      .withIndex('by_couple_date', (q) => q.eq('coupleId', member.coupleId).gte('date', from < yearStart ? from : yearStart))
      .collect();
    const byDate = new Map(rows.map((r) => [r.date, r.count]));
    const cells = Array.from({ length: WEEKS * 7 }, (_, i) => Math.min(4, byDate.get(addDays(from, i)) ?? 0));
    const year = rows.filter((r) => r.date >= yearStart && r.count > 0).length;
    return { cells, from, year, today: (byDate.get(today) ?? 0) > 0 };
  },
});

// One day's count, whether it was edited by hand, and the 20+ min visits behind it.
export const day = query({
  args: { date: v.string() },
  handler: async (ctx, { date }) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member || !validDate(date)) return null;
    const row = await ctx.db.query('metDays').withIndex('by_couple_date', (q) => q.eq('coupleId', member.coupleId).eq('date', date)).unique();
    const mid = Date.parse(`${date}T12:00:00Z`);
    // ponytail: only visits that started within 3 days before; a visit that long would need a wider scan.
    const near = await ctx.db
      .query('togetherSessions')
      .withIndex('by_couple_start', (q) => q.eq('coupleId', member.coupleId).gte('startAt', mid - 3 * DAY).lt('startAt', mid + DAY))
      .collect();
    const sessions = near
      .map((s) => ({ startAt: s.startAt, endAt: s.endAt ?? s.lastTogetherAt }))
      .filter((s) => s.endAt - s.startAt >= MIN_SESSION_MS && dublinDate(s.startAt) <= date && dublinDate(s.endAt) >= date);
    return { count: row?.count ?? 0, manual: row?.source === 'manual', sessions };
  },
});

// Manual add/remove for a past or current day (PRD: overrides always win).
export const setDay = mutation({
  args: { date: v.string(), met: v.boolean() },
  handler: async (ctx, { date, met }) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) throw new Error('Pair first');
    if (!validDate(date) || date > dublinDate(Date.now())) throw new Error('Bad date');
    const row = await ctx.db.query('metDays').withIndex('by_couple_date', (q) => q.eq('coupleId', member.coupleId).eq('date', date)).unique();
    const doc = { count: met ? 1 : 0, source: 'manual' as const, editedBy: user._id };
    if (row) await ctx.db.patch(row._id, doc);
    else await ctx.db.insert('metDays', { coupleId: member.coupleId, date, ...doc });
  },
});
