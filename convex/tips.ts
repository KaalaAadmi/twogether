import { v } from 'convex/values';
import { internalMutation, mutation, query, type QueryCtx } from './_generated/server';
import { PG_TIPS } from './tipsSeed';
import { dublinDate } from './rules';
import { memberOf, requireUser } from './users';

const MAX_TIP = 200;

async function who(ctx: QueryCtx) {
  const user = await requireUser(ctx);
  const member = await memberOf(ctx, user._id);
  if (!member) throw new Error('Pair first');
  return { user, coupleId: member.coupleId };
}

// Run once: `npx convex run tips:seed`. Safe to repeat.
export const seed = internalMutation({
  args: {},
  handler: async (ctx) => {
    const have = new Set((await ctx.db.query('tips').withIndex('by_pool', (q) => q.eq('pool', 'pg')).collect()).filter((t) => !t.coupleId).map((t) => t.text));
    for (const text of PG_TIPS) if (!have.has(text)) await ctx.db.insert('tips', { pool: 'pg', text, active: true });
  },
});

// Tip of the day: the same for both of you (chosen by Dublin date), skipping any either of you voted down.
export const today = query({
  args: {},
  handler: async (ctx) => {
    const { user, coupleId } = await who(ctx);
    const date = dublinDate(Date.now());
    const pool = (await ctx.db.query('tips').withIndex('by_pool', (q) => q.eq('pool', 'pg')).take(500)).filter((t) => t.active && (!t.coupleId || t.coupleId === coupleId));
    const members = await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).collect();
    const down = new Set<string>();
    for (const t of pool) for (const m of members) {
      const x = await ctx.db.query('tipVotes').withIndex('by_tip_user', (q) => q.eq('tipId', t._id).eq('userId', m.userId)).unique();
      if (x && x.vote < 0) down.add(t._id);
    }
    const ok = pool.filter((t) => !down.has(t._id));
    if (!ok.length) return { date, tip: null, mine: [] };
    const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
    const t = ok[day % ok.length];
    const vote = await ctx.db.query('tipVotes').withIndex('by_tip_user', (q) => q.eq('tipId', t._id).eq('userId', user._id)).unique();
    const names = new Map(members.map((m) => [m.userId, m.userId === user._id ? 'you' : 'your partner']));
    const own = pool.filter((p) => p.coupleId).map((p) => ({ _id: p._id, text: p.text, by: names.get(p.createdBy!) ?? 'you' }));
    return { date, tip: { _id: t._id, text: t.text, loved: vote?.vote === 1 }, mine: own };
  },
});

export const vote = mutation({
  args: { tipId: v.id('tips'), vote: v.union(v.literal(1), v.literal(-1)) },
  handler: async (ctx, a) => {
    const { user, coupleId } = await who(ctx);
    const t = await ctx.db.get(a.tipId);
    if (!t || t.pool !== 'pg' || (t.coupleId && t.coupleId !== coupleId)) throw new Error('Not found');
    const prev = await ctx.db.query('tipVotes').withIndex('by_tip_user', (q) => q.eq('tipId', a.tipId).eq('userId', user._id)).unique();
    if (prev) await ctx.db.patch(prev._id, { vote: a.vote });
    else await ctx.db.insert('tipVotes', { tipId: a.tipId, userId: user._id, vote: a.vote });
  },
});

export const add = mutation({
  args: { text: v.string() },
  handler: async (ctx, { text }) => {
    const { user, coupleId } = await who(ctx);
    const clean = text.trim();
    if (!clean || clean.length > MAX_TIP) throw new Error(`Tips are 1-${MAX_TIP} characters`);
    await ctx.db.insert('tips', { pool: 'pg', text: clean, coupleId, createdBy: user._id, active: true });
  },
});
