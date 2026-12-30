// Bedtime stories are text to read: the ready-made library, or written by an LLM about the two of you. Either of you can record
// one (audio in R2). Rows of kind 'recorded' in `stories` are the older stand-alone recordings, which have no text.
import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { action, internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { me } from './calendar';
import { signGet } from './media';
import { LIBRARY } from './storyLibrary';
import { nameFor } from './push';
import { audioKeyOk, cleanDurationMs, GEN_PER_DAY, parseStory, readSeconds, storyPrompt } from './rules';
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
// "you", or what I call my partner.
async function namer(ctx: QueryCtx, w: Awaited<ReturnType<typeof who>>) {
  const members = await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', w.coupleId)).take(2);
  const other = members.find((m) => m.userId !== w.user._id);
  const partner = w.member.partnerNickname ?? (other && (await ctx.db.get(other.userId))?.name) ?? 'your partner';
  return (userId: Id<'users'>) => (userId === w.user._id ? 'you' : partner);
}

type StoryRef = Id<'libraryStories'> | Id<'stories'>;
const recordingsOf = (ctx: QueryCtx, coupleId: Id<'couples'>, ref: StoryRef) =>
  ctx.db.query('storyRecordings').withIndex('by_couple_story', (q) => q.eq('coupleId', coupleId).eq('storyRef', ref)).take(10);

const firstLine = (text = '') => text.trim().split('\n')[0].slice(0, 90);

const reads = async (ctx: QueryCtx, coupleId: Id<'couples'>) =>
  new Map((await ctx.db.query('storyReads').withIndex('by_couple_ref', (q) => q.eq('coupleId', coupleId)).take(300)).map((r) => [r.ref, r.count]));

// The ready-made library, the AI stories written for this couple (newest first) and their older stand-alone recordings.
export const list = query({
  args: {},
  handler: async (ctx) => {
    const w = await who(ctx);
    const counts = await reads(ctx, w.coupleId);
    const name = await namer(ctx, w);
    // ponytail: two people × 130 stories at most
    const recorded = await ctx.db.query('storyRecordings').withIndex('by_couple_story', (q) => q.eq('coupleId', w.coupleId)).take(300);
    const badge = (ref: string) => recorded.filter((r) => r.storyRef === ref).map((r) => name(r.recordedBy)).sort().join(' and ') || null;
    const rows = await ctx.db.query('stories').withIndex('by_couple_time', (q) => q.eq('coupleId', w.coupleId)).order('desc').take(MAX_LIST);
    const lib = await ctx.db.query('libraryStories').withIndex('by_order').take(MAX_LIST);
    const row = (s: { _id: string; title: string; text?: string }) => ({ _id: s._id, title: s.title, line: firstLine(s.text), reads: counts.get(s._id) ?? 0, recordedBy: badge(s._id) });
    return {
      library: lib.map(row),
      written: rows.filter((s) => s.kind === 'generated').map(row),
      recordings: rows.filter((s) => s.kind === 'recorded').map((s) => ({ ...row(s), recordedBy: name(s.createdBy) })),
    };
  },
});

export const get = query({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const w = await who(ctx);
    const libId = ctx.db.normalizeId('libraryStories', id), sid = ctx.db.normalizeId('stories', id);
    const l = libId ? await ctx.db.get(libId) : null;
    const s = sid ? await ctx.db.get(sid) : null;
    if (!l && (!s || s.coupleId !== w.coupleId)) return null; // deleted: the screen says so instead of crashing
    const name = await namer(ctx, w);
    const rows = s?.kind === 'recorded'
      ? (s.audioKey ? [{ _id: s._id as string, recordedBy: s.createdBy, audioKey: s.audioKey, durationMs: (s.seconds ?? 0) * 1000 }] : [])
      : await recordingsOf(ctx, w.coupleId, (libId ?? sid)!);
    return {
      _id: id,
      title: (l ?? s)!.title,
      kind: l ? ('library' as const) : s!.kind,
      text: (l ?? s)!.text ?? null,
      deletable: !!s,
      recordings: await Promise.all(rows.map(async (r) => ({ _id: r._id as string, by: name(r.recordedBy), mine: r.recordedBy === w.user._id, durationMs: r.durationMs, url: await signGet(r.audioKey) }))),
    };
  },
});

// "Mark as read" on the story screen.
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

/** One recording per person per story: saving again replaces mine (the phone asks first). */
export const saveRecording = mutation({
  args: { story: v.string(), audioKey: v.string(), durationMs: v.number() },
  handler: async (ctx, a): Promise<void> => {
    const { user, coupleId } = await who(ctx);
    const libId = ctx.db.normalizeId('libraryStories', a.story), sid = ctx.db.normalizeId('stories', a.story);
    const l = libId ? await ctx.db.get(libId) : null;
    const s = sid ? await ctx.db.get(sid) : null;
    const story = l ?? (s && s.coupleId === coupleId && s.kind === 'generated' ? s : null);
    if (!story) throw new ConvexError('Story not found');
    const durationMs = cleanDurationMs(a.durationMs);
    if (durationMs === null) throw new ConvexError('Nothing recorded');
    if (!audioKeyOk(coupleId, a.audioKey)) throw new ConvexError('Bad recording');
    for (const old of (await recordingsOf(ctx, coupleId, story._id)).filter((r) => r.recordedBy === user._id)) {
      await ctx.db.delete(old._id);
      if (old.audioKey !== a.audioKey) await ctx.scheduler.runAfter(0, internal.media.purge, { keys: [old.audioKey] });
    }
    await ctx.db.insert('storyRecordings', { coupleId, storyRef: story._id, recordedBy: user._id, audioKey: a.audioKey, durationMs, createdAt: Date.now() });
    const to = (await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).take(2)).find((m) => m.userId !== user._id);
    if (to) {
      const title = `${await nameFor(ctx, user._id, to.userId)} recorded "${story.title}" for you`;
      await ctx.scheduler.runAfter(0, internal.push.send, { toId: to.userId, title, channelId: 'default', pref: 'recordings' });
    }
  },
});

async function dropRecordings(ctx: MutationCtx, rows: Doc<'storyRecordings'>[]) {
  for (const r of rows) await ctx.db.delete(r._id);
  if (rows.length) await ctx.scheduler.runAfter(0, internal.media.purge, { keys: rows.map((r) => r.audioKey) });
}

export const remove = mutation({
  args: { id: v.id('stories') },
  handler: async (ctx, { id }) => {
    const { s, coupleId } = await mine(ctx, id);
    await dropRecordings(ctx, await recordingsOf(ctx, coupleId, id));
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
    const recorded = await ctx.db.query('storyRecordings').withIndex('by_couple_story', (q) => q.eq('coupleId', coupleId)).take(200);
    await dropRecordings(ctx, recorded);
    if (rows.length === 200 || recorded.length === 200) await ctx.scheduler.runAfter(0, internal.stories.purge, { coupleId });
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
