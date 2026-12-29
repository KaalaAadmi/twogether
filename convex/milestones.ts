import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { action, internalAction, internalMutation, internalQuery, query, type QueryCtx } from './_generated/server';
import { friendly, g, GoogleError, googleToken, me } from './calendar';
import { allDayBody, cleanMilestone, countdownText, dublinDate, nextOccurrence } from './rules';
import { memberOf, requireUser } from './users';

const kind = v.union(v.literal('met'), v.literal('first_date'), v.literal('together_since'), v.literal('custom'));
const gone = (e: unknown) => e instanceof GoogleError && (e.status === 404 || e.status === 410);
const ev = (calendarId: string, id?: string) => `/calendars/${encodeURIComponent(calendarId)}/events${id ? `/${encodeURIComponent(id)}` : ''}`;

// Every goal in the couple's recent notes. ponytail: reads the 200 most recently edited notes; paginate if a couple ever has more.
async function goalRows(ctx: QueryCtx, coupleId: Id<'couples'>) {
  const notes = (await ctx.db.query('notes').withIndex('by_couple_updated', (q) => q.eq('coupleId', coupleId)).order('desc').take(200)).filter((n) => n.kind === 'goal');
  const rows = [];
  for (const n of notes) {
    const goal = await ctx.db.query('goals').withIndex('by_note', (q) => q.eq('noteId', n._id)).unique();
    if (goal) rows.push({ goalId: goal._id, noteId: n._id, title: n.title, date: goal.dueDate, googleEventId: goal.googleEventId, dirty: goal.eventDirty, archived: n.archived });
  }
  return rows;
}

// Everything the Milestones screen shows. The client works out "days" so nothing here depends on the clock.
export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) return null;
    const ms = await ctx.db.query('milestones').withIndex('by_couple', (q) => q.eq('coupleId', member.coupleId)).take(100);
    const goals = (await goalRows(ctx, member.coupleId)).filter((r) => !r.archived && r.date);
    return {
      milestones: ms.map((m) => ({ _id: m._id, kind: m.kind, title: m.title, date: m.date, yearly: m.yearly })),
      goals: goals.map((r) => ({ noteId: r.noteId, title: r.title, date: r.date! })),
    };
  },
});

// ---------- Google ----------
type Row = { title: string; date: string; yearly: boolean; googleEventId?: string };

// Creates or updates the all-day event; returns its id. A deleted event is recreated.
async function push(token: string, calendarId: string, r: Row, k: 'milestone' | 'goal', createdBy?: string): Promise<string> {
  const body = allDayBody({ title: r.title, date: r.date, yearly: r.yearly, kind: k, ...(createdBy && { createdBy }) });
  if (r.googleEventId) {
    try {
      return (await g<{ id: string }>(token, ev(calendarId, r.googleEventId), { method: 'PATCH', body: { recurrence: null, ...body } })).id; // null clears a repeat that was turned off
    } catch (e) { if (!gone(e)) throw e; }
  }
  return (await g<{ id: string }>(token, ev(calendarId), { method: 'POST', body })).id;
}

export const upsert = internalMutation({
  args: { coupleId: v.id('couples'), id: v.optional(v.id('milestones')), kind, title: v.string(), date: v.string(), yearly: v.boolean() },
  handler: async (ctx, { id, ...a }): Promise<{ id: Id<'milestones'>; googleEventId?: string }> => {
    // met / first date / together since exist once per couple; saving one again replaces it.
    const old = id ? await ctx.db.get(id)
      : a.kind === 'custom' ? null
      : (await ctx.db.query('milestones').withIndex('by_couple', (q) => q.eq('coupleId', a.coupleId)).take(100)).find((m) => m.kind === a.kind) ?? null;
    if (old && old.coupleId !== a.coupleId) throw new ConvexError('Not found');
    if (old) { await ctx.db.patch(old._id, { title: a.title, date: a.date, yearly: a.yearly }); return { id: old._id, googleEventId: old.googleEventId }; }
    return { id: await ctx.db.insert('milestones', a) };
  },
});

export const setEvent = internalMutation({
  args: { id: v.id('milestones'), googleEventId: v.string() },
  handler: async (ctx, { id, googleEventId }) => { await ctx.db.patch(id, { googleEventId }); },
});

export const one = internalQuery({
  args: { id: v.id('milestones') },
  handler: async (ctx, { id }) => ctx.db.get(id),
});

export const drop = internalMutation({
  args: { id: v.id('milestones') },
  handler: async (ctx, { id }) => { await ctx.db.delete(id); },
});

export const save = action({
  args: { id: v.optional(v.id('milestones')), kind, title: v.string(), date: v.string(), yearly: v.boolean() },
  handler: async (ctx, a): Promise<void> => {
    const w = await me(ctx);
    const c = cleanMilestone(a);
    if (typeof c === 'string') throw new ConvexError(c);
    const yearly = a.kind === 'custom' ? a.yearly : true; // anniversaries always repeat
    const row = await ctx.runMutation(internal.milestones.upsert, { coupleId: w.coupleId, ...(a.id && { id: a.id }), kind: a.kind, ...c, yearly });
    if (!w.calendarId) return; // goes to Google once a calendar is chosen (publish)
    // Saved locally already. A failed create is retried by the hourly publish; a failed update throws so the same Save can be repeated.
    try {
      const eventId = await push(await googleToken(w.clerkId), w.calendarId, { ...c, yearly, googleEventId: row.googleEventId }, 'milestone', w.userId);
      if (eventId !== row.googleEventId) await ctx.runMutation(internal.milestones.setEvent, { id: row.id, googleEventId: eventId });
    } catch (e) { if (row.googleEventId) friendly(e); }
  },
});

export const remove = action({
  args: { id: v.id('milestones') },
  handler: async (ctx, { id }): Promise<void> => {
    const w = await me(ctx);
    const m = await ctx.runQuery(internal.milestones.one, { id });
    if (!m || m.coupleId !== w.coupleId) return;
    if (m.googleEventId && w.calendarId) {
      try { await g(await googleToken(w.clerkId), ev(w.calendarId, m.googleEventId), { method: 'DELETE' }); } catch (e) { if (!gone(e)) return friendly(e); }
    }
    await ctx.runMutation(internal.milestones.drop, { id });
  },
});

// ---------- keeping Google in step (hourly via calendar.maintain, and right after a goal changes) ----------
export const pending = internalQuery({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }) => {
    const ms = await ctx.db.query('milestones').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).take(100);
    const goals = await goalRows(ctx, coupleId);
    return {
      addMilestones: ms.filter((m) => !m.googleEventId).map((m) => ({ id: m._id, title: m.title, date: m.date, yearly: m.yearly })),
      addGoals: goals.filter((r) => !r.archived && r.date && !r.googleEventId).map((r) => ({ goalId: r.goalId, title: r.title, date: r.date! })),
      moveGoals: goals.filter((r) => !r.archived && r.date && r.googleEventId && r.dirty).map((r) => ({ goalId: r.goalId, title: r.title, date: r.date!, googleEventId: r.googleEventId! })),
      dropGoals: goals.filter((r) => (r.archived || !r.date) && r.googleEventId).map((r) => ({ goalId: r.goalId, googleEventId: r.googleEventId! })),
    };
  },
});

export const setGoalEvent = internalMutation({
  args: { goalId: v.id('goals'), googleEventId: v.optional(v.string()), date: v.optional(v.string()) },
  // `date` is what Google now has; if the goal moved again meanwhile it stays dirty and is pushed next time.
  handler: async (ctx, { goalId, googleEventId, date }) => {
    const goal = await ctx.db.get(goalId);
    if (goal) await ctx.db.patch(goalId, { googleEventId, eventDirty: googleEventId && goal.dueDate !== date ? true : undefined });
  },
});

// ponytail: two publishes running at once (hourly + right after a goal change) could create one event twice; add a lock if it ever shows up.
export const publish = internalAction({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }): Promise<void> => {
    const c = await ctx.runQuery(internal.calendar.syncCtx, { coupleId });
    if (!c) return;
    const p = await ctx.runQuery(internal.milestones.pending, { coupleId });
    if (!p.addMilestones.length && !p.addGoals.length && !p.moveGoals.length && !p.dropGoals.length) return;
    const token = await googleToken(c.clerkId);
    for (const m of p.addMilestones) await ctx.runMutation(internal.milestones.setEvent, { id: m.id, googleEventId: await push(token, c.calendarId, m, 'milestone') });
    for (const r of [...p.addGoals, ...p.moveGoals]) await ctx.runMutation(internal.milestones.setGoalEvent, { goalId: r.goalId, date: r.date, googleEventId: await push(token, c.calendarId, { ...r, yearly: false }, 'goal') });
    for (const r of p.dropGoals) {
      try { await g(token, ev(c.calendarId, r.googleEventId), { method: 'DELETE' }); } catch (e) { if (!gone(e)) throw e; }
      await ctx.runMutation(internal.milestones.setGoalEvent, { goalId: r.goalId });
    }
  },
});

// The shared calendar changed: their events are in the old one, so publish them again into the new one.
export const forget = internalMutation({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }) => {
    for (const m of await ctx.db.query('milestones').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).take(100)) await ctx.db.patch(m._id, { googleEventId: undefined });
    for (const r of await goalRows(ctx, coupleId)) if (r.googleEventId) await ctx.db.patch(r.goalId, { googleEventId: undefined });
    await ctx.scheduler.runAfter(0, internal.milestones.publish, { coupleId });
  },
});

// Daily (crons.ts). push.send drops it for anyone who has not turned Countdowns on.
// ponytail: reads every couple's milestones, fine for a handful of couples.
export const remind = internalMutation({
  args: {},
  handler: async (ctx) => {
    const today = dublinDate(Date.now());
    for (const couple of await ctx.db.query('couples').take(20)) {
      const members = await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', couple._id)).collect();
      for (const m of await ctx.db.query('milestones').withIndex('by_couple', (q) => q.eq('coupleId', couple._id)).take(100)) {
        const next = nextOccurrence(m.date, m.yearly, today);
        const title = next && countdownText(next.days, m.title);
        if (!title) continue;
        for (const x of members) await ctx.scheduler.runAfter(0, internal.push.send, { toId: x.userId, title, channelId: 'default', pref: 'countdowns' });
      }
    }
  },
});
