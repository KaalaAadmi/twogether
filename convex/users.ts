import { v } from 'convex/values';
import { mutation, query, type QueryCtx } from './_generated/server';
import { MOODS } from './rules';

export async function currentUser(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return ctx.db.query('users').withIndex('by_clerk', (q) => q.eq('clerkId', identity.subject)).unique();
}

export async function requireUser(ctx: QueryCtx) {
  const user = await currentUser(ctx);
  if (!user) throw new Error('Not signed in');
  return user;
}

export async function memberOf(ctx: QueryCtx, userId: Awaited<ReturnType<typeof requireUser>>['_id']) {
  return ctx.db.query('coupleMembers').withIndex('by_user', (q) => q.eq('userId', userId)).unique();
}

// Creates our user row on first sign-in. Safe to call repeatedly.
export const ensure = mutation({
  args: { name: v.optional(v.string()), email: v.optional(v.string()) }, // from Clerk; the auth token doesn't always carry them
  handler: async (ctx, a) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error('Not signed in');
    const name = a.name?.trim().slice(0, 80) || identity.name || identity.givenName || 'Me';
    const email = a.email?.trim().slice(0, 200) || identity.email || '';
    const existing = await currentUser(ctx);
    if (existing) {
      const patch = { ...(a.name?.trim() && existing.name !== name ? { name } : {}), ...(a.email?.trim() && existing.email !== email ? { email } : {}) };
      if (Object.keys(patch).length) await ctx.db.patch(existing._id, patch);
      return existing._id;
    }
    return ctx.db.insert('users', {
      clerkId: identity.subject,
      name,
      email,
      timezone: 'Europe/Dublin',
      createdAt: Date.now(),
    });
  },
});

// The mood shown to my partner; null clears it.
export const setMood = mutation({
  args: { mood: v.union(v.string(), v.null()) },
  handler: async (ctx, { mood }) => {
    const user = await requireUser(ctx);
    if (mood !== null && !MOODS.includes(mood)) throw new Error('Pick one of the moods');
    await ctx.db.patch(user._id, { mood: mood ?? undefined });
  },
});

// null = not provisioned yet; couple null = signed in but unpaired.
export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return null;
    const member = await memberOf(ctx, user._id);
    if (!member) return { user, member: null, couple: null, partner: null };
    const couple = await ctx.db.get(member.coupleId);
    const all = await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', member.coupleId)).collect();
    const other = all.find((m) => m.userId !== user._id);
    const partner = other ? await ctx.db.get(other.userId) : null;
    // calendarWatch holds the webhook secret; never send it to a client.
    const safe = couple && { ...couple, calendarWatch: undefined, calendarSyncToken: undefined };
    return { user, member, couple: safe, partner: partner && { name: partner.name } };
  },
});
