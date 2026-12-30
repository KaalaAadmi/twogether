// Bedtime stories are text to read: the ready-made library, or written by an LLM about the two of you. Either of you can record
// one (audio in R2). Rows of kind 'recorded' in `stories` are the older stand-alone recordings, which have no text.
import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { internalAction, internalMutation, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { signGet } from './media';
import { LIBRARY } from './storyLibrary';
import { nameFor } from './push';
import { CLOUD_AFTER_MS } from './aiRules';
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

// AI stories are jobs for the worker on the home AI box (ai.ts). With LLM_API_KEY set, Gemini writes the ones it
// hasn't claimed after two minutes.
const storyJobs = (ctx: QueryCtx, coupleId: Id<'couples'>) =>
  ctx.db.query('aiJobs').withIndex('by_couple_kind_created', (q) => q.eq('coupleId', coupleId).eq('kind', 'story')).order('desc').take(50);

// The newest one, for "Writing your story…".
export const writing = query({
  args: {},
  handler: async (ctx) => {
    const { coupleId } = await who(ctx);
    const [job] = await storyJobs(ctx, coupleId);
    return job ? { _id: job._id, status: job.status, storyId: job.storyId ?? null } : null;
  },
});

export const generate = mutation({
  args: {},
  handler: async (ctx): Promise<Id<'aiJobs'>> => {
    const { user, member, coupleId } = await who(ctx);
    const cloud = !!process.env.LLM_API_KEY;
    if (!cloud && !process.env.AI_WORKER_SECRET) throw new ConvexError('Story writing is not set up yet.');
    const jobs = await storyJobs(ctx, coupleId);
    const open = jobs.find((j) => j.status === 'queued' || j.status === 'running');
    if (open) return open._id; // one at a time, whoever asked
    const now = Date.now();
    if (jobs.filter((j) => j.status !== 'failed' && j.createdAt > now - 86_400_000).length >= GEN_PER_DAY) throw new ConvexError('That’s enough stories for today. Try again tomorrow.');
    const other = (await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).take(2)).find((m) => m.userId !== user._id);
    const partner = other && (await ctx.db.get(other.userId));
    const first = (s?: string) => s?.trim().split(/\s+/)[0] ?? '';
    const mems = await ctx.db.query('memories').withIndex('by_couple_date', (q) => q.eq('coupleId', coupleId)).order('desc').take(5);
    const input = {
      names: [first(user.name) || 'You', member.partnerNickname ?? (first(partner?.name) || 'your partner')],
      memories: mems.map((m) => (m.placeName ? `${m.title} at ${m.placeName}` : m.title)),
    };
    const id = await ctx.db.insert('aiJobs', { kind: 'story', coupleId, userId: user._id, input, status: 'queued', attempts: 0, createdAt: now });
    if (cloud) await ctx.scheduler.runAfter(CLOUD_AFTER_MS, internal.stories.cloudWrite, { id });
    return id;
  },
});

// The fallback. LLM_MODEL overrides the default model.
// shortcut: Gemini only, one attempt. If it fails the job is failed and the app offers another try.
export const cloudWrite = internalAction({
  args: { id: v.id('aiJobs') },
  handler: async (ctx, { id }): Promise<void> => {
    const key = process.env.LLM_API_KEY;
    const input = await ctx.runMutation(internal.ai.claimForCloud, { id, hasKey: !!key });
    if (!input || !key) return;
    let story: { title: string; text: string } | null = null;
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.LLM_MODEL ?? 'gemini-flash-latest'}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts: [{ text: storyPrompt({ names: input.names ?? [], memories: input.memories ?? [] }) }] }], generationConfig: { maxOutputTokens: 8192 } }),
      });
      if (!res.ok) console.error('story LLM', res.status, (await res.text()).slice(0, 300)); // the key is never in the body
      else {
        const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        story = parseStory(body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '');
      }
    } catch (e) {
      console.error('story LLM', String(e));
    }
    await ctx.runMutation(internal.ai.complete, { id, ok: !!story, ...(story ? { output: JSON.stringify(story) } : { error: 'cloud writer failed' }) });
  },
});
