import { v } from 'convex/values';
import { internal } from './_generated/api';
import type { Doc } from './_generated/dataModel';
import { internalAction, mutation, query, type QueryCtx } from './_generated/server';
import { signGet } from './media';
import { REACTIONS, VERDICTS, cleanMoment } from './rules';
import { memberOf, requireUser } from './users';

const type = v.union(v.literal('outfit'), v.literal('food'), v.literal('general'));
const MAX_LIST = 200; // ponytail: the feed, search and month grid all work on the latest 200; page it when you pass that
const MAX_COMMENT = 300;

async function who(ctx: QueryCtx) {
  const user = await requireUser(ctx);
  const member = await memberOf(ctx, user._id);
  if (!member) throw new Error('Pair first');
  return { user, coupleId: member.coupleId };
}
async function mine(ctx: QueryCtx, id: Doc<'moments'>['_id']) {
  const w = await who(ctx);
  const m = await ctx.db.get(id);
  if (!m || m.coupleId !== w.coupleId) throw new Error('Moment not found');
  return { ...w, m };
}
async function partnerOf(ctx: QueryCtx, coupleId: Doc<'couples'>['_id'], me: Doc<'users'>['_id']) {
  return (await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).collect()).find((x) => x.userId !== me)?.userId;
}

async function summary(ctx: QueryCtx, m: Doc<'moments'>, me: Doc<'users'>['_id']) {
  const rx = await ctx.db.query('reactions').withIndex('by_target', (q) => q.eq('targetType', 'moment').eq('targetId', m._id)).take(50);
  const comments = await ctx.db.query('comments').withIndex('by_moment', (q) => q.eq('momentId', m._id)).take(100);
  return {
    reactions: REACTIONS.map((emoji) => ({ emoji, n: rx.filter((r) => r.emoji === emoji).length, mine: rx.some((r) => r.emoji === emoji && r.userId === me) })),
    comments,
  };
}

export const list = query({
  args: { type: v.optional(type), search: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const { user, coupleId } = await who(ctx);
    const t = a.type;
    const rows = await (t
      ? ctx.db.query('moments').withIndex('by_couple_type_time', (q) => q.eq('coupleId', coupleId).eq('type', t))
      : ctx.db.query('moments').withIndex('by_couple_time', (q) => q.eq('coupleId', coupleId))
    ).order('desc').take(MAX_LIST);
    const needle = a.search?.trim().toLowerCase();
    const hit = needle ? rows.filter((m) => `${m.placeName ?? ''} ${m.caption ?? ''}`.toLowerCase().includes(needle)) : rows;
    return Promise.all(hit.map(async (m) => {
      const s = await summary(ctx, m, user._id);
      return {
        _id: m._id, type: m.type, caption: m.caption ?? null, placeName: m.placeName ?? null, createdAt: m.createdAt,
        mine: m.authorId === user._id, thumbs: await Promise.all(m.thumbKeys.map(signGet)),
        verdict: m.verdict ?? null, pickedIndex: m.pickedIndex ?? null,
        reactions: s.reactions.filter((r) => r.n), comments: s.comments.length,
      };
    }));
  },
});

// Newest moment, for the Home card. No photos, so it's cheap.
export const latest = query({
  args: {},
  handler: async (ctx) => {
    const { user, coupleId } = await who(ctx);
    const m = await ctx.db.query('moments').withIndex('by_couple_time', (q) => q.eq('coupleId', coupleId)).order('desc').first();
    return m && { _id: m._id, type: m.type, mine: m.authorId === user._id, placeName: m.placeName ?? null, caption: m.caption ?? null, createdAt: m.createdAt };
  },
});

export const get = query({
  args: { id: v.id('moments') },
  handler: async (ctx, { id }) => {
    const { user, m } = await mine(ctx, id);
    const s = await summary(ctx, m, user._id);
    return {
      _id: m._id, type: m.type, caption: m.caption ?? null, placeName: m.placeName ?? null, createdAt: m.createdAt, mine: m.authorId === user._id,
      photos: await Promise.all(m.mediaKeys.map(signGet)), verdict: m.verdict ?? null, pickedIndex: m.pickedIndex ?? null,
      memoryId: m.memoryId ?? null, reactions: s.reactions,
      comments: s.comments.map((c) => ({ _id: c._id, text: c.text, createdAt: c.createdAt, mine: c.authorId === user._id })),
    };
  },
});

export const create = mutation({
  args: { type, caption: v.optional(v.string()), placeName: v.optional(v.string()), lat: v.optional(v.number()), lng: v.optional(v.number()), mediaKeys: v.array(v.string()), thumbKeys: v.array(v.string()) },
  handler: async (ctx, a) => {
    const { user, coupleId } = await who(ctx);
    const clean = cleanMoment(coupleId, a);
    if (typeof clean === 'string') throw new Error(clean);
    const id = await ctx.db.insert('moments', {
      coupleId, authorId: user._id, type: a.type, mediaKeys: a.mediaKeys, thumbKeys: a.thumbKeys, createdAt: Date.now(), ...clean,
      ...(a.type === 'food' && a.lat !== undefined && a.lng !== undefined && { lat: a.lat, lng: a.lng }),
    });
    const to = await partnerOf(ctx, coupleId, user._id);
    if (to) await ctx.scheduler.runAfter(0, internal.moments.notify, { fromId: user._id, toId: to, what: a.type === 'outfit' ? 'outfit' : 'post' });
    return id;
  },
});

// The partner answers an outfit check: a verdict for one photo, or a pick for two.
export const answer = mutation({
  args: { id: v.id('moments'), verdict: v.optional(v.string()), pickedIndex: v.optional(v.number()) },
  handler: async (ctx, a) => {
    const { user, m } = await mine(ctx, a.id);
    if (m.type !== 'outfit' || m.authorId === user._id) throw new Error('Only your partner can answer');
    if (m.mediaKeys.length === 2) {
      if (a.pickedIndex !== 0 && a.pickedIndex !== 1) throw new Error('Pick one');
      await ctx.db.patch(a.id, { pickedIndex: a.pickedIndex, verdict: undefined });
    } else {
      if (!a.verdict || !VERDICTS.includes(a.verdict)) throw new Error('Pick a verdict');
      await ctx.db.patch(a.id, { verdict: a.verdict, pickedIndex: undefined });
    }
    await ctx.scheduler.runAfter(0, internal.moments.notify, { fromId: user._id, toId: m.authorId, what: 'verdict' });
  },
});

export const comment = mutation({
  args: { id: v.id('moments'), text: v.string() },
  handler: async (ctx, a) => {
    const { user, m } = await mine(ctx, a.id);
    const text = a.text.trim();
    if (!text || text.length > MAX_COMMENT) throw new Error(`Comments are 1-${MAX_COMMENT} characters`);
    await ctx.db.insert('comments', { momentId: a.id, authorId: user._id, text, createdAt: Date.now() });
    if (m.authorId !== user._id) await ctx.scheduler.runAfter(0, internal.moments.notify, { fromId: user._id, toId: m.authorId, what: 'comment' });
  },
});

export const react = mutation({
  args: { id: v.id('moments'), emoji: v.string() },
  handler: async (ctx, a) => {
    const { user, m } = await mine(ctx, a.id);
    if (!REACTIONS.includes(a.emoji)) throw new Error('Unknown reaction');
    const rows = await ctx.db.query('reactions').withIndex('by_target', (q) => q.eq('targetType', 'moment').eq('targetId', a.id)).take(50);
    const had = rows.find((r) => r.userId === user._id && r.emoji === a.emoji);
    if (had) return ctx.db.delete(had._id);
    await ctx.db.insert('reactions', { targetType: 'moment', targetId: a.id, userId: user._id, emoji: a.emoji, at: Date.now() });
    if (m.authorId !== user._id) await ctx.scheduler.runAfter(0, internal.moments.notify, { fromId: user._id, toId: m.authorId, what: 'reaction' });
  },
});

export const remove = mutation({
  args: { id: v.id('moments') },
  handler: async (ctx, { id }) => {
    const { user, m } = await mine(ctx, id);
    if (m.authorId !== user._id) throw new Error('Only the poster can delete this');
    for (const c of await ctx.db.query('comments').withIndex('by_moment', (q) => q.eq('momentId', id)).collect()) await ctx.db.delete(c._id);
    for (const r of await ctx.db.query('reactions').withIndex('by_target', (q) => q.eq('targetType', 'moment').eq('targetId', id)).collect()) await ctx.db.delete(r._id);
    await ctx.db.delete(id);
    // A moment saved to Memories leaves its photos to the memory.
    if (!m.memoryId) await ctx.scheduler.runAfter(0, internal.media.purge, { keys: [...m.mediaKeys, ...m.thumbKeys] });
  },
});

const TEXT = {
  outfit: ['asked for an outfit verdict', 'urgent', 'outfit'], post: ['shared a moment', 'default', 'comments'], verdict: ['answered your outfit check', 'default', 'outfit'],
  comment: ['commented on a moment', 'default', 'comments'], reaction: ['reacted to a moment', 'default', 'comments'],
  postReaction: ['reacted to your post', 'default', 'comments'],
} as const;

// Generic wording only: never the caption or the photo.
export const notify = internalAction({
  args: { fromId: v.id('users'), toId: v.id('users'), what: v.union(v.literal('outfit'), v.literal('post'), v.literal('verdict'), v.literal('comment'), v.literal('reaction'), v.literal('postReaction')) },
  handler: async (ctx, { fromId, toId, what }) => {
    const name = await ctx.runQuery(internal.push.label, { fromId, toId });
    await ctx.runAction(internal.push.send, { toId, title: `${name} ${TEXT[what][0]}`, channelId: TEXT[what][1], pref: TEXT[what][2] });
  },
});
