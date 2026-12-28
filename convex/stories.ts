// Bedtime stories: recorded by one of you (audio in R2) or written by an LLM about the two of you (text, read aloud on the phone).
import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { action, internalMutation, internalQuery, mutation, query, type QueryCtx } from './_generated/server';
import { me } from './calendar';
import { signGet } from './media';
import { LIBRARY } from './storyLibrary';
import { audioKeyOk, cleanStory, GEN_PER_DAY, parseStory, readSeconds, storyPrompt } from './rules';
import { memberOf, requireUser } from './users';

const MAX_LIST = 100;

async function who(ctx: QueryCtx) {
  const user = await requireUser(ctx);
  const member = await memberOf(ctx, user._id);
  if (!member) throw new Error('Pair first');
  return { user, member, coupleId: member.coupleId };
}
async function mine(ctx: QueryCtx, id: Id<'stories'>) {
  const w = await who(ctx);
  const s = await ctx.db.get(id);
  if (!s || s.coupleId !== w.coupleId) throw new Error('Story not found');
  return { ...w, s };
}
async function byLine(ctx: QueryCtx, w: Awaited<ReturnType<typeof who>>, s: Doc<'stories'>) {
  if (s.kind === 'generated') return 'about you two';
  if (s.createdBy === w.user._id) return 'recorded by you';
  const p = await ctx.db.get(s.createdBy);
  return `recorded by ${w.member.partnerNickname ?? p?.name ?? 'your partner'}`;
}

const reads = async (ctx: QueryCtx, coupleId: Id<'couples'>) =>
  new Map((await ctx.db.query('storyReads').withIndex('by_couple_ref', (q) => q.eq('coupleId', coupleId)).take(300)).map((r) => [r.ref, r.count]));

// `mine` = this couple's own stories (recorded + AI), newest first; `library` = the ready-made ones in their fixed order. Both carry how many times the couple has finished them.
export const list = query({
  args: {},
  handler: async (ctx) => {
    const w = await who(ctx);
    const counts = await reads(ctx, w.coupleId);
    const rows = await ctx.db.query('stories').withIndex('by_couple_time', (q) => q.eq('coupleId', w.coupleId)).order('desc').take(MAX_LIST);
    const lib = await ctx.db.query('libraryStories').withIndex('by_order').take(MAX_LIST);
    return {
      mine: await Promise.all(rows.map(async (s) => ({ _id: s._id as string, title: s.title, kind: s.kind, seconds: s.seconds ?? 0, by: await byLine(ctx, w, s), reads: counts.get(s._id) ?? 0 }))),
      library: lib.map((l) => ({ _id: l._id as string, title: l.title, seconds: l.seconds, reads: counts.get(l._id) ?? 0 })),
    };
  },
});

export const get = query({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const w = await who(ctx);
    const libId = ctx.db.normalizeId('libraryStories', id);
    if (libId) {
      const l = await ctx.db.get(libId);
      if (!l) throw new Error('Story not found');
      return { _id: id, title: l.title, kind: 'library' as const, seconds: l.seconds, by: 'Bedtime library', text: l.text as string | null, audio: null as string | null, deletable: false };
    }
    const sid = ctx.db.normalizeId('stories', id);
    const s = sid && (await ctx.db.get(sid));
    if (!s || s.coupleId !== w.coupleId) throw new Error('Story not found');
    return { _id: id, title: s.title, kind: s.kind, seconds: s.seconds ?? 0, by: await byLine(ctx, w, s), text: s.text ?? null, audio: s.audioKey ? await signGet(s.audioKey) : null, deletable: true };
  },
});

// Called when a story plays to the end.
export const markRead = mutation({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const { coupleId } = await who(ctx);
    const lib = ctx.db.normalizeId('libraryStories', id), sid = ctx.db.normalizeId('stories', id);
    const ok = lib ? !!(await ctx.db.get(lib)) : !!sid && (await ctx.db.get(sid))?.coupleId === coupleId;
    if (!ok) throw new Error('Story not found');
    const row = await ctx.db.query('storyReads').withIndex('by_couple_ref', (q) => q.eq('coupleId', coupleId).eq('ref', id)).unique();
    if (row) await ctx.db.patch(row._id, { count: row.count + 1, lastAt: Date.now() });
    else await ctx.db.insert('storyReads', { coupleId, ref: id, count: 1, lastAt: Date.now() });
  },
});

// Loads / refreshes the ready-made stories: `npx convex run stories:seedLibrary` (again on prod before release). Matches on title, so re-running only updates text.
export const seedLibrary = internalMutation({
  args: {},
  handler: async (ctx) => {
    const have = new Map((await ctx.db.query('libraryStories').take(500)).map((l) => [l.title, l._id]));
    let added = 0;
    for (const [i, [title, text]] of LIBRARY.entries()) {
      const row = { title, text, seconds: readSeconds(text), order: i };
      const id = have.get(title);
      if (id) await ctx.db.patch(id, row);
      else { await ctx.db.insert('libraryStories', row); added++; }
    }
    return { added, total: LIBRARY.length };
  },
});

export const create = mutation({
  args: { title: v.string(), seconds: v.number(), audioKey: v.string() },
  handler: async (ctx, a) => {
    const { user, coupleId } = await who(ctx);
    const clean = cleanStory(a);
    if (typeof clean === 'string') throw new ConvexError(clean);
    if (!audioKeyOk(coupleId, a.audioKey)) throw new ConvexError('Bad recording');
    return ctx.db.insert('stories', { coupleId, kind: 'recorded', audioKey: a.audioKey, createdBy: user._id, createdAt: Date.now(), ...clean });
  },
});

export const remove = mutation({
  args: { id: v.id('stories') },
  handler: async (ctx, { id }) => {
    const { s } = await mine(ctx, id);
    await ctx.db.delete(id);
    if (s.audioKey) await ctx.scheduler.runAfter(0, internal.media.purge, { keys: [s.audioKey] });
  },
});

export const purge = internalMutation({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }): Promise<void> => {
    const rows = await ctx.db.query('stories').withIndex('by_couple_time', (q) => q.eq('coupleId', coupleId)).take(200);
    const keys = rows.flatMap((s) => (s.audioKey ? [s.audioKey] : []));
    for (const s of rows) await ctx.db.delete(s._id);
    if (keys.length) await ctx.scheduler.runAfter(0, internal.media.purge, { keys });
    for (const r of await ctx.db.query('storyReads').withIndex('by_couple_ref', (q) => q.eq('coupleId', coupleId)).take(200)) await ctx.db.delete(r._id);
    if (rows.length === 200) await ctx.scheduler.runAfter(0, internal.stories.purge, { coupleId });
  },
});

// What the prompt needs, plus how many AI stories the couple already made today.
export const genCtx = internalQuery({
  args: { userId: v.id('users'), coupleId: v.id('couples') },
  handler: async (ctx, { userId, coupleId }) => {
    const user = await ctx.db.get(userId);
    const member = await memberOf(ctx, userId);
    const other = (await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).collect()).find((m) => m.userId !== userId);
    const partner = other && (await ctx.db.get(other.userId));
    const first = (s?: string) => s?.trim().split(/\s+/)[0] ?? '';
    const recent = await ctx.db.query('stories').withIndex('by_couple_time', (q) => q.eq('coupleId', coupleId).gte('createdAt', Date.now() - 86_400_000)).collect();
    const mems = await ctx.db.query('memories').withIndex('by_couple_date', (q) => q.eq('coupleId', coupleId)).order('desc').take(5);
    return {
      names: [first(user?.name) || 'You', member?.partnerNickname ?? (first(partner?.name) || 'your partner')] as [string, string],
      memories: mems.map((m) => (m.placeName ? `${m.title} at ${m.placeName}` : m.title)),
      today: recent.filter((s) => s.kind === 'generated').length,
    };
  },
});

export const saveGenerated = internalMutation({
  args: { coupleId: v.id('couples'), userId: v.id('users'), title: v.string(), text: v.string() },
  handler: async (ctx, a): Promise<Id<'stories'>> =>
    ctx.db.insert('stories', { coupleId: a.coupleId, kind: 'generated', title: a.title, text: a.text, seconds: readSeconds(a.text), createdBy: a.userId, createdAt: Date.now() }),
});

// Needs LLM_API_KEY on Convex (a Google AI Studio / Gemini key); LLM_MODEL overrides the default model.
// ponytail: Gemini only, one attempt, no streaming (the phone waits ~20 s). Add a provider switch or streaming if that ever hurts.
export const generate = action({
  args: {},
  handler: async (ctx): Promise<Id<'stories'>> => {
    const w = await me(ctx);
    const key = process.env.LLM_API_KEY;
    if (!key) throw new ConvexError('Story writing is not set up yet.');
    const g = await ctx.runQuery(internal.stories.genCtx, { userId: w.userId, coupleId: w.coupleId });
    if (g.today >= GEN_PER_DAY) throw new ConvexError('That’s enough stories for today. Try again tomorrow.');
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.LLM_MODEL ?? 'gemini-flash-latest'}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ text: storyPrompt(g) }] }], generationConfig: { maxOutputTokens: 8192 } }),
    });
    if (!res.ok) {
      console.error('story LLM', res.status, (await res.text()).slice(0, 300)); // the key is never in the body
      throw new ConvexError(res.status === 402 || res.status === 429 ? 'The story writer is out of credit or over its limit. Check the Gemini billing.' : res.status === 401 || res.status === 403 ? 'The story writer’s key was refused.' : 'The story writer is busy. Try again in a minute.');
    }
    const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const story = parseStory(body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '');
    if (!story) throw new ConvexError('The story came out wrong. Try again.');
    return ctx.runMutation(internal.stories.saveGenerated, { coupleId: w.coupleId, userId: w.userId, ...story });
  },
});
