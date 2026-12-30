// Photos, short notes and doodles sent to the partner's home-screen widget.
import { v } from 'convex/values';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { internalQuery, mutation, query, type QueryCtx } from './_generated/server';
import { signGet } from './media';
import { cleanPost, REACTIONS } from './rules';
import { memberOf, requireUser } from './users';

const kind = v.union(v.literal('photo'), v.literal('note'), v.literal('doodle'));
const thumbOf = (key: string) => key.replace(/\.jpg$/, '-t.jpg'); // media.uploadUrls names them this way

async function who(ctx: QueryCtx) {
  const user = await requireUser(ctx);
  const member = await memberOf(ctx, user._id);
  if (!member) throw new Error('Pair first');
  return { user, coupleId: member.coupleId };
}
async function mine(ctx: QueryCtx, id: Id<'widgetPosts'>) {
  const w = await who(ctx);
  const post = await ctx.db.get(id);
  if (!post || post.coupleId !== w.coupleId) throw new Error('Not found');
  return { ...w, post };
}
const reactionsOf = (ctx: QueryCtx, id: Id<'widgetPosts'>) => ctx.db.query('reactions').withIndex('by_target', (q) => q.eq('targetType', 'widgetPost').eq('targetId', id)).take(50);

// What a widget shows: the newest post the partner sent. `url` is a short-lived link to the small copy.
async function newestFor(ctx: QueryCtx, coupleId: Id<'couples'>, me: Id<'users'>) {
  const rows = await ctx.db.query('widgetPosts').withIndex('by_couple_time', (q) => q.eq('coupleId', coupleId)).order('desc').take(20);
  const p = rows.find((r) => r.fromId !== me);
  if (!p) return null;
  const from = await ctx.db.get(p.fromId);
  const self = await memberOf(ctx, me);
  return { id: p._id, kind: p.kind, text: p.text ?? '', from: self?.partnerNickname ?? from?.name ?? 'Your partner', url: p.mediaKey ? await signGet(thumbOf(p.mediaKey)) : null };
}

export const latest = query({
  args: {},
  // Null rather than a throw when unpaired: Home is still subscribed at the moment of unpairing.
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    return member ? newestFor(ctx, member.coupleId, user._id) : null;
  },
});

// The same, for a phone woken in the background (http.ts /latest-post): it has its upload key, not a sign-in.
export const forDevice = internalQuery({
  args: { uploadKeyHash: v.string() },
  handler: async (ctx, { uploadKeyHash }) => {
    const d = await ctx.db.query('devices').withIndex('by_upload_key', (q) => q.eq('uploadKeyHash', uploadKeyHash)).unique();
    if (!d) return null;
    const member = await memberOf(ctx, d.userId);
    return { post: member ? await newestFor(ctx, member.coupleId, d.userId) : null };
  },
});

export const get = query({
  args: { id: v.string() },
  handler: async (ctx, a) => {
    const { user, coupleId } = await who(ctx);
    const id = ctx.db.normalizeId('widgetPosts', a.id); // it arrives from a deep link
    const p = id && (await ctx.db.get(id));
    if (!id || !p || p.coupleId !== coupleId) return null;
    const rx = await reactionsOf(ctx, id);
    return {
      _id: id, kind: p.kind, text: p.text ?? '', createdAt: p.createdAt, mine: p.fromId === user._id,
      url: p.mediaKey ? await signGet(p.mediaKey) : null,
      reactions: REACTIONS.map((emoji) => ({ emoji, n: rx.filter((r) => r.emoji === emoji).length, mine: rx.some((r) => r.emoji === emoji && r.userId === user._id) })),
    };
  },
});

export const create = mutation({
  args: { kind, text: v.optional(v.string()), mediaKey: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const { user, coupleId } = await who(ctx);
    const clean = cleanPost(coupleId, a);
    if (typeof clean === 'string') throw new Error(clean);
    const id = await ctx.db.insert('widgetPosts', { coupleId, fromId: user._id, kind: a.kind, ...clean, createdAt: Date.now() });
    const members = await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).collect();
    const to = members.find((m) => m.userId !== user._id)?.userId;
    if (to) await ctx.scheduler.runAfter(0, internal.push.postPing, { fromId: user._id, toId: to, what: a.kind });
    return id;
  },
});

export const react = mutation({
  args: { id: v.id('widgetPosts'), emoji: v.string() },
  handler: async (ctx, a) => {
    const { user, post } = await mine(ctx, a.id);
    if (!REACTIONS.includes(a.emoji)) throw new Error('Unknown reaction');
    const had = (await reactionsOf(ctx, a.id)).find((r) => r.userId === user._id && r.emoji === a.emoji);
    if (had) return ctx.db.delete(had._id);
    await ctx.db.insert('reactions', { targetType: 'widgetPost', targetId: a.id, userId: user._id, emoji: a.emoji, at: Date.now() });
    if (post.fromId !== user._id) await ctx.scheduler.runAfter(0, internal.moments.notify, { fromId: user._id, toId: post.fromId, what: 'postReaction' });
  },
});

export const remove = mutation({
  args: { id: v.id('widgetPosts') },
  handler: async (ctx, { id }) => {
    const { user, post }: { user: Doc<'users'>; post: Doc<'widgetPosts'> } = await mine(ctx, id);
    if (post.fromId !== user._id) throw new Error('Only the sender can delete this');
    for (const r of await reactionsOf(ctx, id)) await ctx.db.delete(r._id);
    await ctx.db.delete(id);
    if (post.mediaKey) await ctx.scheduler.runAfter(0, internal.media.purge, { keys: [post.mediaKey, thumbOf(post.mediaKey)] });
  },
});
