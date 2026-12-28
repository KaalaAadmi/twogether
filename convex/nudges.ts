import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalAction, mutation } from './_generated/server';
import { memberOf, requireUser } from './users';

const MIN_GAP_MS = 5_000;
const MAX_PER_HOUR = 30;

// One tap. Rate limited so a stuck finger can't buzz her phone all night.
export const send = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) throw new Error('Pair first');
    const now = Date.now();
    const recent = await ctx.db
      .query('nudges')
      .withIndex('by_couple_time', (q) => q.eq('coupleId', member.coupleId).gte('sentAt', now - 60 * 60_000))
      .collect();
    const mine = recent.filter((n) => n.fromId === user._id);
    if (mine.length >= MAX_PER_HOUR || mine.some((n) => now - n.sentAt < MIN_GAP_MS)) return { sent: false as const };
    await ctx.db.insert('nudges', { coupleId: member.coupleId, fromId: user._id, sentAt: now });
    const others = await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', member.coupleId)).collect();
    const to = others.find((m) => m.userId !== user._id);
    if (to) await ctx.scheduler.runAfter(0, internal.nudges.deliver, { fromId: user._id, toId: to.userId });
    return { sent: true as const };
  },
});

export const deliver = internalAction({
  args: { fromId: v.id('users'), toId: v.id('users') },
  handler: async (ctx, { fromId, toId }) => {
    const name = await ctx.runQuery(internal.push.label, { fromId, toId });
    await ctx.runAction(internal.push.send, { toId, title: `${name} is thinking of you`, channelId: 'nudge', pref: 'nudge' });
  },
});
