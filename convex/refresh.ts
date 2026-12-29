import { v } from 'convex/values';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { internalMutation, mutation, query, type MutationCtx } from './_generated/server';
import { HOUR_MS, refreshAllowed } from './rules';
import { wantsPref } from './push';
import { memberOf, requireUser } from './users';

/** How long a silent ask gets before the opt-in "tap to share" notification goes out. */
const FALLBACK_MS = 45_000;

// "Update": asks the partner's phone for a fresh fix. Rate limited (30 s gap, 20 an hour) so it can't spam their phone.
export const request = mutation({
  args: {},
  handler: async (ctx): Promise<{ sent: true } | { sent: false; reason: 'gap' | 'cap' | 'alone' }> => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) throw new Error('Pair first');
    const now = Date.now();
    const to = (await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', member.coupleId)).take(2)).find((m) => m.userId !== user._id);
    if (!to) return { sent: false, reason: 'alone' };
    const mine = await ctx.db.query('refreshRequests').withIndex('by_from_time', (q) => q.eq('fromId', user._id)).take(100);
    const allowed = refreshAllowed(mine.map((r) => r.requestedAt), now);
    if (allowed !== 'ok') return { sent: false, reason: allowed };
    for (const r of mine) if (now - r.requestedAt >= HOUR_MS) await ctx.db.delete(r._id);
    const id = await ctx.db.insert('refreshRequests', { coupleId: member.coupleId, fromId: user._id, toId: to.userId, requestedAt: now });
    await ctx.scheduler.runAfter(0, internal.push.refreshPing, { fromId: user._id, toId: to.userId });
    await ctx.scheduler.runAfter(FALLBACK_MS, internal.refresh.fallback, { id });
    return { sent: true };
  },
});

/** My latest ask. The "no answer" timeout is worked out on the phone: queries don't read the clock. */
export const status = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const r = await ctx.db.query('refreshRequests').withIndex('by_from_time', (q) => q.eq('fromId', user._id)).order('desc').first();
    return r && { requestedAt: r.requestedAt, answeredAt: r.answeredAt ?? null };
  },
});

/** Called by every upload from `userId`: a fix taken around or after the ask answers it. */
export async function answerRequests(ctx: MutationCtx, userId: Id<'users'>, points: { recordedAt: number }[], now: number) {
  const open = await ctx.db.query('refreshRequests').withIndex('by_to_answered', (q) => q.eq('toId', userId).eq('answeredAt', undefined)).take(20);
  // 60 s: the phone may answer with a fix it took just before being asked.
  for (const r of open) if (points.some((p) => p.recordedAt >= r.requestedAt - 60_000)) await ctx.db.patch(r._id, { answeredAt: now });
}

// Opt-in on the answering side ("show me a notification to share"), for when their phone couldn't answer by itself.
export const fallback = internalMutation({
  args: { id: v.id('refreshRequests') },
  handler: async (ctx, { id }): Promise<void> => {
    const r = await ctx.db.get(id);
    if (!r || r.answeredAt || !(await wantsPref(ctx, r.toId, 'sharePrompt'))) return;
    const name = await ctx.runQuery(internal.push.label, { fromId: r.fromId, toId: r.toId });
    await ctx.scheduler.runAfter(0, internal.push.send, { toId: r.toId, title: `${name} would like to see where you are`, body: 'Tap to share your location', channelId: 'default', data: { type: 'refresh-tap' } });
  },
});
