// Memories: saved from a moment, or offered when the two of you are somewhere new together (see met.ts).
import { v } from 'convex/values';
import { internal } from './_generated/api';
import type { Doc } from './_generated/dataModel';
import { internalAction, internalMutation, internalQuery, mutation, query, type QueryCtx } from './_generated/server';
import { signGet } from './media';
import { cleanMemory, dublinDate, thumbKey } from './rules';
import { memberOf, requireUser } from './users';

const MAX_LIST = 300; // ponytail: timeline and map both read the latest 300; page it past that

async function who(ctx: QueryCtx) {
  const user = await requireUser(ctx);
  const member = await memberOf(ctx, user._id);
  if (!member) throw new Error('Pair first');
  return { user, coupleId: member.coupleId };
}
async function mine(ctx: QueryCtx, id: Doc<'memories'>['_id']) {
  const w = await who(ctx);
  const m = await ctx.db.get(id);
  if (!m || m.coupleId !== w.coupleId) throw new Error('Memory not found');
  return { ...w, m };
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const { coupleId } = await who(ctx);
    const rows = await ctx.db.query('memories').withIndex('by_couple_date', (q) => q.eq('coupleId', coupleId)).order('desc').take(MAX_LIST);
    return Promise.all(rows.map(async (m) => ({
      _id: m._id, title: m.title, date: m.date, placeName: m.placeName ?? null,
      lat: m.lat ?? null, lng: m.lng ?? null, thumb: m.mediaKeys[0] ? await signGet(thumbKey(m.mediaKeys[0])) : null,
    })));
  },
});

export const get = query({
  args: { id: v.id('memories') },
  handler: async (ctx, { id }) => {
    const { m } = await mine(ctx, id);
    return {
      _id: m._id, title: m.title, caption: m.caption ?? null, date: m.date, placeName: m.placeName ?? null,
      photos: await Promise.all(m.mediaKeys.map(signGet)),
    };
  },
});

export const update = mutation({
  args: { id: v.id('memories'), title: v.string(), caption: v.optional(v.string()) },
  handler: async (ctx, a) => {
    await mine(ctx, a.id);
    const clean = cleanMemory(a);
    if (typeof clean === 'string') throw new Error(clean);
    await ctx.db.patch(a.id, { title: clean.title, caption: clean.caption });
  },
});

// "Save to Memories" on a moment. The memory shares the moment's photos; deleting the moment then leaves them alone.
export const fromMoment = mutation({
  args: { momentId: v.id('moments') },
  handler: async (ctx, { momentId }) => {
    const { user, coupleId } = await who(ctx);
    const m = await ctx.db.get(momentId);
    if (!m || m.coupleId !== coupleId) throw new Error('Moment not found');
    if (m.memoryId) return m.memoryId;
    const clean = cleanMemory({ title: m.placeName || m.caption || 'A moment', caption: m.caption });
    if (typeof clean === 'string') throw new Error(clean);
    const id = await ctx.db.insert('memories', {
      coupleId, createdBy: user._id, ...clean, mediaKeys: m.mediaKeys, date: dublinDate(m.createdAt),
      ...(m.lat !== undefined && m.lng !== undefined && { lat: m.lat, lng: m.lng }), ...(m.placeName && { placeName: m.placeName }),
    });
    await ctx.db.patch(momentId, { memoryId: id });
    return id;
  },
});

export const remove = mutation({
  args: { id: v.id('memories') },
  handler: async (ctx, { id }) => {
    const { coupleId, m } = await mine(ctx, id);
    const moments = await ctx.db.query('moments').withIndex('by_couple_time', (q) => q.eq('coupleId', coupleId)).order('desc').take(200);
    const owner = moments.filter((x) => x.memoryId === id);
    for (const x of owner) await ctx.db.patch(x._id, { memoryId: undefined });
    await ctx.db.delete(id);
    // ponytail: a moment older than the latest 200 isn't found here, so its shared photos would be purged; raise the limit if that ever matters.
    if (!owner.length && m.mediaKeys.length) await ctx.scheduler.runAfter(0, internal.media.purge, { keys: [...m.mediaKeys, ...m.mediaKeys.map(thumbKey)] });
  },
});

// ---------- together somewhere new ----------
export const pendingVisit = query({
  args: {},
  handler: async (ctx) => {
    const { coupleId } = await who(ctx);
    const [s] = await ctx.db.query('togetherSessions').withIndex('by_couple_start', (q) => q.eq('coupleId', coupleId)).order('desc').take(1);
    return s?.prompt === 'pending' && s.lat !== undefined && s.lng !== undefined ? { _id: s._id, lat: s.lat, lng: s.lng, startAt: s.startAt } : null;
  },
});

async function pending(ctx: QueryCtx, id: Doc<'togetherSessions'>['_id']) {
  const w = await who(ctx);
  const s = await ctx.db.get(id);
  if (!s || s.coupleId !== w.coupleId || s.prompt !== 'pending') throw new Error('That prompt is gone');
  return { ...w, s };
}
export const saveVisit = mutation({
  args: { sessionId: v.id('togetherSessions'), title: v.string(), placeName: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const { user, coupleId, s } = await pending(ctx, a.sessionId);
    const clean = cleanMemory({ title: a.title });
    if (typeof clean === 'string') throw new Error(clean);
    const placeName = a.placeName?.trim().slice(0, 80);
    await ctx.db.insert('memories', { coupleId, createdBy: user._id, title: clean.title, mediaKeys: [], date: dublinDate(s.startAt), lat: s.lat, lng: s.lng, ...(placeName && { placeName }) });
    await ctx.db.patch(a.sessionId, { prompt: 'done' });
  },
});
export const dismissVisit = mutation({
  args: { sessionId: v.id('togetherSessions') },
  handler: async (ctx, { sessionId }) => {
    await pending(ctx, sessionId);
    await ctx.db.patch(sessionId, { prompt: 'done' });
  },
});

export const members = internalQuery({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }) => (await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).collect()).map((m) => m.userId),
});
// Generic wording only; the place name is never put in a push.
export const promptPush = internalAction({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }) => {
    for (const toId of await ctx.runQuery(internal.memories.members, { coupleId }))
      await ctx.runAction(internal.push.send, { toId, title: 'You are somewhere new together', body: 'Save it to Memories?', channelId: 'default', pref: 'memories' });
  },
});

// Unpair: memories go with the rest of the shared data.
export const purge = internalMutation({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }): Promise<void> => {
    const rows = await ctx.db.query('memories').withIndex('by_couple_date', (q) => q.eq('coupleId', coupleId)).take(200);
    const keys = new Set<string>();
    for (const m of rows) { m.mediaKeys.forEach((k) => keys.add(k)); await ctx.db.delete(m._id); }
    // ponytail: photos shared with a still-existing moment are removed along with it; moments themselves stay archived.
    if (keys.size) await ctx.scheduler.runAfter(0, internal.media.purge, { keys: [...keys, ...[...keys].map(thumbKey)] });
    if (rows.length === 200) await ctx.scheduler.runAfter(0, internal.memories.purge, { coupleId });
  },
});
