// Period sharing. She chooses the level; her phone uploads what Health Connect holds; the partner reads it only while sharing is on.
// Never pushed, never in a widget: nothing here sends a notification (scripts/leak.check.ts checks).
import { v } from 'convex/values';
import type { Id } from './_generated/dataModel';
import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { cleanPeriods, predictPeriod } from './rules';
import { memberOf, requireUser } from './users';

const level = v.union(v.literal('dates'), v.literal('dates_flow'));

// Queries answer null when unpaired (Home is still subscribed at the moment of unpairing); changes refuse.
async function paired(ctx: QueryCtx) {
  const user = await requireUser(ctx);
  const member = await memberOf(ctx, user._id);
  return member ? { userId: user._id, coupleId: member.coupleId } : null;
}
async function who(ctx: QueryCtx) {
  const w = await paired(ctx);
  if (!w) throw new Error('Pair first');
  return w;
}
const shareOf = (ctx: QueryCtx, ownerId: Id<'users'>) => ctx.db.query('cycleShares').withIndex('by_owner', (q) => q.eq('ownerId', ownerId)).unique();
const recordsOf = (ctx: QueryCtx, ownerId: Id<'users'>) => ctx.db.query('cycleRecords').withIndex('by_owner_start', (q) => q.eq('ownerId', ownerId)).take(500);
async function clear(ctx: MutationCtx, ownerId: Id<'users'>) {
  for (const r of await recordsOf(ctx, ownerId)) await ctx.db.delete(r._id);
}

/** My own sharing setting, or null when it was never turned on. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const w = await paired(ctx);
    if (!w) return null;
    const { userId } = w;
    const s = await shareOf(ctx, userId);
    return s && { level: s.level, active: s.active, sourceApp: s.sourceApp ?? null, updatedAt: s.updatedAt, periods: (await recordsOf(ctx, userId)).length };
  },
});

export const setLevel = mutation({
  args: { level },
  handler: async (ctx, a) => {
    const { userId, coupleId } = await who(ctx);
    const s = await shareOf(ctx, userId);
    const next = { ownerId: userId, coupleId, level: a.level, active: true, updatedAt: Date.now() };
    if (s) await ctx.db.patch(s._id, next);
    else await ctx.db.insert('cycleShares', next);
    // Stepping down removes flow at once, not at the next upload.
    if (a.level === 'dates') for (const r of await recordsOf(ctx, userId)) if (r.flow) await ctx.db.patch(r._id, { flow: undefined });
  },
});

export const stop = mutation({
  args: {},
  handler: async (ctx) => {
    const { userId } = await who(ctx);
    const s = await shareOf(ctx, userId);
    if (s) await ctx.db.patch(s._id, { active: false, sourceApp: undefined, updatedAt: Date.now() });
    await clear(ctx, userId);
  },
});

/** Replaces what is stored with what Health Connect holds now. Ignored unless sharing is on. */
export const upload = mutation({
  args: { periods: v.array(v.object({ startDate: v.string(), endDate: v.string(), flow: v.optional(v.string()) })), sourceApp: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const { userId } = await who(ctx);
    const s = await shareOf(ctx, userId);
    if (!s?.active) return;
    await clear(ctx, userId);
    for (const p of cleanPeriods(a.periods, s.level === 'dates_flow')) await ctx.db.insert('cycleRecords', { ownerId: userId, ...p });
    await ctx.db.patch(s._id, { sourceApp: a.sourceApp?.slice(0, 100), updatedAt: Date.now() });
  },
});

/** What I may see of my partner's. Null unless they are sharing right now. */
export const partner = query({
  args: {},
  handler: async (ctx) => {
    const w = await paired(ctx);
    if (!w) return null;
    const { userId, coupleId } = w;
    const other = (await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).collect()).find((m) => m.userId !== userId);
    const s = other && (await shareOf(ctx, other.userId));
    if (!other || !s?.active || s.coupleId !== coupleId) return null;
    const rows = await recordsOf(ctx, other.userId);
    const last = rows[rows.length - 1];
    return {
      next: predictPeriod(rows.map((r) => r.startDate)),
      last: last ? { startDate: last.startDate, endDate: last.endDate, flow: s.level === 'dates_flow' ? (last.flow ?? null) : null } : null,
    };
  },
});
