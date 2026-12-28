import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { requireUser, memberOf } from './users';

export const MIN_RADIUS_M = 150; // PRD: radius at least 150 m

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return ctx.db.query('places').withIndex('by_user', (q) => q.eq('userId', user._id)).collect();
  },
});

export const save = mutation({
  args: { name: v.string(), lat: v.number(), lng: v.number(), radiusM: v.number(), isHome: v.boolean() },
  handler: async (ctx, a) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) throw new Error('Pair first');
    const name = a.name.trim();
    if (!name || name.length > 40) throw new Error('Name must be 1-40 characters');
    if (Math.abs(a.lat) > 90 || Math.abs(a.lng) > 180) throw new Error('Bad coordinates');
    const radiusM = Math.min(Math.max(a.radiusM, MIN_RADIUS_M), 2000);
    const existing = await ctx.db.query('places').withIndex('by_user', (q) => q.eq('userId', user._id)).collect();
    if (a.isHome) for (const p of existing.filter((p) => p.isHome)) await ctx.db.patch(p._id, { isHome: false });
    return ctx.db.insert('places', { userId: user._id, coupleId: member.coupleId, name, lat: a.lat, lng: a.lng, radiusM, isHome: a.isHome });
  },
});

export const remove = mutation({
  args: { id: v.id('places') },
  handler: async (ctx, { id }) => {
    const user = await requireUser(ctx);
    const p = await ctx.db.get(id);
    if (p && p.userId === user._id) await ctx.db.delete(id);
  },
});
