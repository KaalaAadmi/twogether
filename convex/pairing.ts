import { v } from 'convex/values';
import type { Id } from './_generated/dataModel';
import { internal } from './_generated/api';
import { mutation, query, type MutationCtx } from './_generated/server';
import { HOUR_MS, INVITE_TTL_MS, MAX_WRONG_PER_HOUR, cleanNickname, isRedeemable, newCode, normalizeCode } from './rules';
import { currentUser, memberOf, requireUser } from './users';

export async function createCouple(ctx: MutationCtx, a: Id<'users'>, b: Id<'users'>, now: number) {
  const coupleId = await ctx.db.insert('couples', { status: 'active', pairedAt: now });
  for (const userId of [a, b]) {
    await ctx.db.insert('coupleMembers', {
      coupleId, userId, realNameInNotifications: false, lockGraceSeconds: 0,
      notificationPrefs: {}, shareNicknameWithPartner: false,
    });
  }
}

// The caller's live invite, if any (so the code survives app restarts).
export const myInvite = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return null;
    const mine = await ctx.db.query('invites').withIndex('by_creator', (q) => q.eq('creatorId', user._id)).collect();
    return mine.find((i) => !i.usedAt && i.expiresAt > Date.now()) ?? null;
  },
});

export const createInvite = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    if (await memberOf(ctx, user._id)) throw new Error('Already paired');
    const now = Date.now();
    const mine = await ctx.db.query('invites').withIndex('by_creator', (q) => q.eq('creatorId', user._id)).collect();
    const live = mine.find((i) => !i.usedAt && i.expiresAt > now);
    if (live) return live.code;
    for (let i = 0; i < 5; i++) {
      const code = newCode(crypto.getRandomValues(new Uint8Array(6)));
      const clash = await ctx.db.query('invites').withIndex('by_code', (q) => q.eq('code', code)).first();
      if (clash) continue;
      await ctx.db.insert('invites', { code, creatorId: user._id, expiresAt: now + INVITE_TTL_MS });
      return code;
    }
    throw new Error('Could not generate a code, try again');
  },
});

// Returns instead of throwing on a wrong code: a throw would roll back the attempt we record.
export const redeemInvite = mutation({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const user = await requireUser(ctx);
    if (await memberOf(ctx, user._id)) throw new Error('Already paired');
    const now = Date.now();
    const recent = await ctx.db
      .query('inviteAttempts')
      .withIndex('by_user_time', (q) => q.eq('userId', user._id).gt('at', now - HOUR_MS))
      .collect();
    if (recent.length >= MAX_WRONG_PER_HOUR) return { ok: false as const, reason: 'locked' as const };

    const invite = await ctx.db.query('invites').withIndex('by_code', (q) => q.eq('code', normalizeCode(code))).first();
    const creatorPaired = invite ? !!(await memberOf(ctx, invite.creatorId)) : false;
    if (!invite || creatorPaired || !isRedeemable(invite, user._id, now)) {
      await ctx.db.insert('inviteAttempts', { userId: user._id, at: now });
      return { ok: false as const, reason: 'invalid' as const, left: MAX_WRONG_PER_HOUR - recent.length - 1 };
    }

    await createCouple(ctx, invite.creatorId, user._id, now);
    await ctx.db.patch(invite._id, { usedAt: now });
    return { ok: true as const };
  },
});

// What I call my partner (PRD: up to 20 characters, emoji allowed).
export const setNickname = mutation({
  args: { nickname: v.string() },
  handler: async (ctx, { nickname }) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) throw new Error('Pair first');
    const clean = cleanNickname(nickname);
    if (!clean) throw new Error('Nickname must be 1-20 characters');
    await ctx.db.patch(member._id, { partnerNickname: clean });
  },
});

// "Use real name in notifications": the other phone's pushes then say my partner's real name, not my nickname for them.
export const setRealName = mutation({
  args: { on: v.boolean() },
  handler: async (ctx, { on }) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) throw new Error('Pair first');
    await ctx.db.patch(member._id, { realNameInNotifications: on });
  },
});

// One switch on Settings › Notifications. `key` is checked on the server so a bad client can't bloat the record.
const PREFS = ['place', 'onway', 'nudge', 'outfit', 'comments', 'events', 'countdowns', 'memories', 'sharePrompt', 'posts', 'recordings'];
export const setPref = mutation({
  args: { key: v.string(), on: v.boolean() },
  handler: async (ctx, { key, on }) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member || !PREFS.includes(key)) throw new Error('Unknown setting');
    await ctx.db.patch(member._id, { notificationPrefs: { ...member.notificationPrefs, [key]: on } });
  },
});

// Ends the pairing for both phones. Shared data is archived (the couple row stays). Removing the member rows locks both
// phones out of naughty data at once; the rows themselves are then deleted in batches by naughty.purge.
export const unpair = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) return;
    const coupleId = member.coupleId;
    for (const m of await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).collect()) {
      const loc = await ctx.db.query('latestLocations').withIndex('by_user', (q) => q.eq('userId', m.userId)).unique();
      if (loc) await ctx.db.delete(loc._id);
      for (const s of await ctx.db.query('cycleShares').withIndex('by_owner', (q) => q.eq('ownerId', m.userId)).take(5)) await ctx.db.delete(s._id);
      for (const r of await ctx.db.query('cycleRecords').withIndex('by_owner_start', (q) => q.eq('ownerId', m.userId)).take(500)) await ctx.db.delete(r._id);
      await ctx.db.delete(m._id);
      await ctx.db.patch(m.userId, { mood: undefined });
      for (const r of await ctx.db.query('refreshRequests').withIndex('by_from_time', (q) => q.eq('fromId', m.userId)).take(100)) await ctx.db.delete(r._id);
    }
    // Stops Google syncing for this couple; the channel just expires on Google's side.
    await ctx.db.patch(coupleId, { status: 'archived', calendarId: undefined, calendarWatch: undefined, calendarSyncToken: undefined });
    await ctx.scheduler.runAfter(0, internal.naughty.purge, { coupleId });
    await ctx.scheduler.runAfter(0, internal.fun.purge, { coupleId });
    await ctx.scheduler.runAfter(0, internal.memories.purge, { coupleId });
    await ctx.scheduler.runAfter(0, internal.live.purge, { coupleId });
    await ctx.scheduler.runAfter(0, internal.stories.purge, { coupleId });
  },
});
