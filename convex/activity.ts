import { query } from './_generated/server';
import { memberOf, requireUser } from './users';

const N = 25;

// Settings › Activity: a quiet history of what my partner did. Generic by design: no captions, no addresses, no naughty data.
export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) return [];
    const other = (await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', member.coupleId)).collect()).find((m) => m.userId !== user._id);
    if (!other) return [];
    const [events, nudges, moments] = await Promise.all([
      ctx.db.query('placeEvents').withIndex('by_user_time', (q) => q.eq('userId', other.userId)).order('desc').take(N),
      ctx.db.query('nudges').withIndex('by_couple_time', (q) => q.eq('coupleId', member.coupleId)).order('desc').take(N * 2),
      ctx.db.query('moments').withIndex('by_couple_time', (q) => q.eq('coupleId', member.coupleId)).order('desc').take(N),
    ]);
    const out: { key: string; icon: 'pin' | 'heart' | 'shirt' | 'img'; text: string; at: number }[] = [];
    for (const e of events) {
      const p = await ctx.db.get(e.placeId);
      if (p) out.push({ key: e._id, icon: 'pin', text: e.kind === 'enter' ? (p.isHome ? 'got home' : `arrived at ${p.name}`) : `left ${p.isHome ? 'home' : p.name}`, at: e.at });
    }
    for (const n of nudges) if (n.fromId === other.userId) out.push({ key: n._id, icon: 'heart', text: 'sent you a nudge', at: n.sentAt });
    for (const m of moments) if (m.authorId === other.userId) out.push({ key: m._id, icon: m.type === 'outfit' ? 'shirt' : 'img', text: m.type === 'outfit' ? 'asked for an outfit verdict' : 'shared a moment', at: m.createdAt });
    return out.sort((a, b) => b.at - a.at).slice(0, N);
  },
});
