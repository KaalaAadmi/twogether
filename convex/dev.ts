// DEV ONLY - delete this file (and src/components/DevPanel.tsx + its two usages) before release.
// Lets one phone test the whole app against a fake partner. Every function refuses unless the deployment has ALLOW_DEV_PAIR=1.
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { mutation, type MutationCtx } from './_generated/server';
import { createCouple } from './pairing';
import { memberOf, requireUser } from './users';

const PREFIX = 'dev-partner-';

async function me(ctx: MutationCtx) {
  if (process.env.ALLOW_DEV_PAIR !== '1') throw new Error('Not enabled');
  return requireUser(ctx);
}

// The fake partner of the caller, or throws if the caller is paired with a real person.
async function fake(ctx: MutationCtx) {
  const user = await me(ctx);
  const mine = await memberOf(ctx, user._id);
  if (!mine) throw new Error('Not paired');
  const members = await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', mine.coupleId)).collect();
  const other = members.find((m) => m.userId !== user._id);
  const partner = other && (await ctx.db.get(other.userId));
  if (!partner?.clerkId.startsWith(PREFIX)) throw new Error('Paired with a real partner');
  return { user, mine, members, partner };
}

export const pair = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await me(ctx);
    if (await memberOf(ctx, user._id)) throw new Error('Already paired');
    const now = Date.now();
    const partner = await ctx.db.insert('users', { clerkId: PREFIX + user._id, name: 'Test Partner', email: '', timezone: 'Europe/Dublin', createdAt: now });
    await createCouple(ctx, user._id, partner, now);
  },
});

export const reset = mutation({
  args: {},
  handler: async (ctx) => {
    const { mine, members, partner } = await fake(ctx);
    for (const m of members) await ctx.db.delete(m._id);
    await ctx.db.delete(mine.coupleId);
    for (const row of await ctx.db.query('latestLocations').withIndex('by_user', (q) => q.eq('userId', partner._id)).collect()) await ctx.db.delete(row._id);
    await ctx.db.delete(partner._id);
  },
});

// Puts the fake partner `offsetM` metres north of my last uploaded location, fresh right now.
export const partnerAt = mutation({
  args: { offsetM: v.number() },
  handler: async (ctx, { offsetM }) => {
    const { user, mine, partner } = await fake(ctx);
    const here = await ctx.db.query('latestLocations').withIndex('by_user', (q) => q.eq('userId', user._id)).unique();
    if (!here) return { ok: false as const };
    const now = Date.now();
    const doc = {
      userId: partner._id, coupleId: mine.coupleId, lat: here.lat + offsetM / 111_320, lng: here.lng, accuracyM: 20,
      battery: 76, charging: false, recordedAt: now, receivedAt: now,
    };
    const row = await ctx.db.query('latestLocations').withIndex('by_user', (q) => q.eq('userId', partner._id)).unique();
    if (row) await ctx.db.replace(row._id, doc);
    else await ctx.db.insert('latestLocations', doc);
    return { ok: true as const };
  },
});

export const runMet = mutation({
  args: {},
  handler: async (ctx) => {
    await fake(ctx);
    await ctx.scheduler.runAfter(0, internal.met.tick);
  },
});

// Push to MYSELF as if the partner did it. Needs a push token on this phone (EAS project + credentials).
export const pushMe = mutation({
  args: { kind: v.union(v.literal('nudge'), v.literal('home')) },
  handler: async (ctx, { kind }) => {
    const { user, partner } = await fake(ctx);
    if (kind === 'nudge') await ctx.scheduler.runAfter(0, internal.nudges.deliver, { fromId: partner._id, toId: user._id });
    else await ctx.scheduler.runAfter(0, internal.push.placeAlert, { fromId: partner._id, toId: user._id, place: 'Home', isHome: true, kind: 'enter' });
  },
});
