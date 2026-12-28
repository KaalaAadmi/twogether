import { mutation } from './_generated/server';
import { internal } from './_generated/api';
import { memberOf, requireUser } from './users';

const MIN_GAP_MS = 30_000;

// "Update" button on the map: asks the partner's phone for a fresh fix. Rate limited so it can't be used to spam her phone.
export const request = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) throw new Error('Pair first');
    const now = Date.now();
    if (member.lastRefreshAt && now - member.lastRefreshAt < MIN_GAP_MS) return { sent: false as const };
    const all = await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', member.coupleId)).collect();
    const to = all.find((m) => m.userId !== user._id);
    if (!to) return { sent: false as const };
    await ctx.db.patch(member._id, { lastRefreshAt: now });
    await ctx.scheduler.runAfter(0, internal.push.refreshPing, { fromId: user._id, toId: to.userId });
    return { sent: true as const };
  },
});
