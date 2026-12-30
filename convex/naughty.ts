// Everything naughty is served from here and nowhere else (see notes.ts `mine`/`list`, which refuse these rows).
// Nothing here pushes, writes to Google, or logs content. unpair deletes it all.
import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import { cleanPlace } from './countries';
import type { Doc, Id } from './_generated/dataModel';
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { likedByBoth, NAUGHTY_KINDS, POOL_TARGET, parseItems, sameKey, type DareItem, type NaughtyKind, type PositionItem, type TipItem } from './aiRules';
import { CHALLENGES, POSITIONS, TIPS } from './naughtySeed';
import { addDays, dublinDate, validDate } from './rules';
import { memberOf, requireUser } from './users';

const MAX_PER_DAY = 20;
const MAX_TITLE = 80;
const MAX_BODY = 5000;
const MAX_TIP = 200;
const MAX_NOTES = 100;
const WEEKS = 53;
const MAX_EXAMPLES = 15; // liked / avoid lines sent to the model

async function who(ctx: QueryCtx) {
  const user = await requireUser(ctx);
  const member = await memberOf(ctx, user._id);
  if (!member) throw new Error('Pair first');
  return { user, coupleId: member.coupleId };
}

// Each pool is the built-in cards plus this couple's own (typed in, or written by the AI box), newest of theirs first.
// shortcut: 500 of their own per pool; page these when a couple gets near it.
const spicyTips = async (ctx: QueryCtx, coupleId: Id<'couples'>) => [
  ...(await ctx.db.query('tips').withIndex('by_pool_couple', (q) => q.eq('pool', 'spicy').eq('coupleId', undefined)).take(500)),
  ...(await ctx.db.query('tips').withIndex('by_pool_couple', (q) => q.eq('pool', 'spicy').eq('coupleId', coupleId)).order('desc').take(500)),
];
const dareDeck = async (ctx: QueryCtx, coupleId: Id<'couples'>) => [
  ...(await ctx.db.query('challenges').withIndex('by_deck_couple', (q) => q.eq('deck', 'naughty').eq('coupleId', undefined)).take(200)),
  ...(await ctx.db.query('challenges').withIndex('by_deck_couple', (q) => q.eq('deck', 'naughty').eq('coupleId', coupleId)).order('desc').take(500)),
];
const cards = async (ctx: QueryCtx, coupleId: Id<'couples'>) => [
  ...(await ctx.db.query('positions').withIndex('by_couple', (q) => q.eq('coupleId', undefined)).take(300)),
  ...(await ctx.db.query('positions').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).order('desc').take(500)),
];
const completions = (ctx: QueryCtx, coupleId: Id<'couples'>) =>
  ctx.db.query('challengeCompletions').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).order('desc').take(1000);
const marksOf = (ctx: QueryCtx, coupleId: Id<'couples'>) =>
  ctx.db.query('positionMarks').withIndex('by_couple_position', (q) => q.eq('coupleId', coupleId)).take(2000);

// Run once: `npx convex run naughty:seed`. Safe to repeat.
export const seed = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (!(await ctx.db.query('challenges').withIndex('by_deck_couple', (q) => q.eq('deck', 'naughty').eq('coupleId', undefined)).first()))
      for (const c of CHALLENGES) await ctx.db.insert('challenges', { deck: 'naughty', ...c });
    if (!(await ctx.db.query('positions').withIndex('by_couple', (q) => q.eq('coupleId', undefined)).first())) for (const p of POSITIONS) await ctx.db.insert('positions', p);
    const spicy = await ctx.db.query('tips').withIndex('by_pool', (q) => q.eq('pool', 'spicy')).collect();
    if (!spicy.some((t) => !t.coupleId)) for (const text of TIPS) await ctx.db.insert('tips', { pool: 'spicy', text, active: true });
  },
});

// ---------- pink graph ----------
export const pink = query({
  args: {},
  handler: async (ctx) => {
    const { coupleId } = await who(ctx);
    const today = dublinDate(Date.now());
    const from = addDays(today, -WEEKS * 7);
    const rows = await ctx.db.query('naughtyEntries').withIndex('by_couple_date', (q) => q.eq('coupleId', coupleId).gte('date', from)).take(5000);
    const days: Record<string, number> = {};
    for (const r of rows) days[r.date] = (days[r.date] ?? 0) + 1;
    const year = rows.filter((r) => r.date.startsWith(today.slice(0, 4))).length;
    return { today, days, year };
  },
});

// Sets one day's total (add, edit, remove: count 0 deletes the day). Shared, so either of us can fix it.
export const setDay = mutation({
  args: { date: v.string(), count: v.number() },
  handler: async (ctx, { date, count }) => {
    const { user, coupleId } = await who(ctx);
    if (!validDate(date) || date > dublinDate(Date.now())) throw new Error('Pick a day that has already happened');
    if (!Number.isInteger(count) || count < 0 || count > MAX_PER_DAY) throw new Error(`Count must be 0-${MAX_PER_DAY}`);
    const rows = await ctx.db.query('naughtyEntries').withIndex('by_couple_date', (q) => q.eq('coupleId', coupleId).eq('date', date)).collect();
    for (const r of rows.slice(count)) await ctx.db.delete(r._id);
    for (let i = rows.length; i < count; i++) await ctx.db.insert('naughtyEntries', { coupleId, loggedBy: user._id, date, at: Date.now() });
  },
});

// ---------- map ----------
// Typed in by hand: a country, maybe a city, a date. Never coordinates.
const place = { countryCode: v.string(), city: v.optional(v.string()), date: v.string() };

export const mapList = query({
  args: {},
  handler: async (ctx) => {
    const { coupleId } = await who(ctx);
    const rows = await ctx.db.query('naughtyMapEntries').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).take(1000);
    return rows.map((r) => ({ _id: r._id, countryCode: r.countryCode, city: r.city ?? '', date: r.date })).sort((a, b) => b.date.localeCompare(a.date));
  },
});

export const mapAdd = mutation({
  args: place,
  handler: async (ctx, a) => {
    const { coupleId } = await who(ctx);
    const clean = cleanPlace(a, dublinDate(Date.now()));
    if (typeof clean === 'string') throw new Error(clean);
    await ctx.db.insert('naughtyMapEntries', { coupleId, ...clean });
  },
});

async function minePlace(ctx: QueryCtx, id: Doc<'naughtyMapEntries'>['_id']) {
  const { coupleId } = await who(ctx);
  const row = await ctx.db.get(id);
  if (!row || row.coupleId !== coupleId) throw new Error('Not found');
  return row;
}

// Either of us can fix or delete an entry.
export const mapUpdate = mutation({
  args: { id: v.id('naughtyMapEntries'), ...place },
  handler: async (ctx, { id, ...a }) => {
    const row = await minePlace(ctx, id);
    const clean = cleanPlace(a, dublinDate(Date.now()));
    if (typeof clean === 'string') throw new Error(clean);
    await ctx.db.replace(row._id, { coupleId: row.coupleId, ...clean });
  },
});

export const mapRemove = mutation({
  args: { id: v.id('naughtyMapEntries') },
  handler: async (ctx, { id }) => { await ctx.db.delete((await minePlace(ctx, id))._id); },
});

// ---------- spicy notes ----------
export const notes = query({
  args: {},
  handler: async (ctx) => {
    const { coupleId } = await who(ctx);
    const all = await ctx.db.query('notes').withIndex('by_couple_updated', (q) => q.eq('coupleId', coupleId)).order('desc').take(300);
    const out = [];
    for (const n of all.filter((n) => n.visibility === 'naughty' && !n.archived).slice(0, MAX_NOTES)) {
      const b = await ctx.db.query('blocks').withIndex('by_note_order', (q) => q.eq('noteId', n._id)).first();
      out.push({ _id: n._id, title: n.title, body: b && !b.deleted ? b.text : '' });
    }
    return out;
  },
});

async function mineNote(ctx: QueryCtx, id: Doc<'notes'>['_id'], coupleId: Doc<'couples'>['_id']) {
  const n = await ctx.db.get(id);
  if (!n || n.coupleId !== coupleId || n.visibility !== 'naughty') throw new Error('Note not found');
  return n;
}

export const saveNote = mutation({
  args: { id: v.optional(v.id('notes')), title: v.string(), body: v.string() },
  handler: async (ctx, a) => {
    const { user, coupleId } = await who(ctx);
    const title = a.title.trim().slice(0, MAX_TITLE);
    if (!title) throw new Error('Give it a title');
    if (a.body.length > MAX_BODY) throw new Error(`Up to ${MAX_BODY} characters`);
    const now = Date.now();
    let id = a.id;
    if (id) { await mineNote(ctx, id, coupleId); await ctx.db.patch(id, { title, updatedAt: now }); }
    else id = await ctx.db.insert('notes', { coupleId, ownerId: user._id, visibility: 'naughty', kind: 'note', title, archived: false, createdAt: now, updatedAt: now });
    const b = await ctx.db.query('blocks').withIndex('by_note_order', (q) => q.eq('noteId', id)).first();
    if (b) await ctx.db.patch(b._id, { text: a.body, deleted: false, updatedAt: now, updatedBy: user._id });
    else await ctx.db.insert('blocks', { noteId: id, coupleId, order: '0', type: 'text', text: a.body, checked: false, deleted: false, updatedAt: now, updatedBy: user._id });
  },
});

export const removeNote = mutation({
  args: { id: v.id('notes') },
  handler: async (ctx, { id }) => {
    const { coupleId } = await who(ctx);
    await mineNote(ctx, id, coupleId);
    for (const b of await ctx.db.query('blocks').withIndex('by_note_order', (q) => q.eq('noteId', id)).collect()) await ctx.db.delete(b._id);
    await ctx.db.delete(id);
  },
});

// ---------- dares ----------
// The client draws at random (a query can't), so it gets the whole small deck and which are done.
export const dares = query({
  args: {},
  handler: async (ctx) => {
    const { user, coupleId } = await who(ctx);
    const deck = await dareDeck(ctx, coupleId);
    const done = new Set((await completions(ctx, coupleId)).map((c) => c.challengeId));
    return deck.filter((c) => !c.skippedBy?.includes(user._id)).map((c) => ({ _id: c._id, text: c.description, context: c.context, done: done.has(c._id), ai: c.source === 'ai' }));
  },
});

async function myDare(ctx: QueryCtx, id: Id<'challenges'>) {
  const w = await who(ctx);
  const c = await ctx.db.get(id);
  if (!c || c.deck !== 'naughty' || (c.coupleId && c.coupleId !== w.coupleId)) throw new Error('Not found');
  return { ...w, c };
}

export const completeDare = mutation({
  args: { id: v.id('challenges') },
  handler: async (ctx, { id }) => {
    const { user, coupleId } = await myDare(ctx, id);
    if (!(await completions(ctx, coupleId)).some((r) => r.challengeId === id)) await ctx.db.insert('challengeCompletions', { coupleId, challengeId: id, completedBy: user._id, at: Date.now() });
  },
});

// Thumbs-down on an AI card: gone for me (like a skipped tip), and the next prompt avoids its kind.
export const skipDare = mutation({
  args: { id: v.id('challenges') },
  handler: async (ctx, { id }) => {
    const { user, c } = await myDare(ctx, id);
    if (c.source === 'ai' && !c.skippedBy?.includes(user._id)) await ctx.db.patch(id, { skippedBy: [...(c.skippedBy ?? []), user._id] });
  },
});

// ---------- position library ----------
// `match` is only ever true when I marked it too, so it can't reveal a pick I haven't made myself.
export const positions = query({
  args: {},
  handler: async (ctx) => {
    const { user, coupleId } = await who(ctx);
    const all = await cards(ctx, coupleId);
    const marks = await marksOf(ctx, coupleId);
    return all.filter((p) => !p.skippedBy?.includes(user._id)).map((p) => {
      const mine = marks.find((m) => m.positionId === p._id && m.userId === user._id);
      const theirs = marks.find((m) => m.positionId === p._id && m.userId !== user._id);
      return {
        _id: p._id, title: p.title, description: p.description, difficulty: p.difficulty, ai: p.source === 'ai',
        want: !!mine?.wantToTry, match: !!mine?.wantToTry && !!theirs?.wantToTry, tried: !!mine?.tried || !!theirs?.tried,
      };
    });
  },
});

async function myCard(ctx: QueryCtx, id: Id<'positions'>) {
  const w = await who(ctx);
  const p = await ctx.db.get(id);
  if (!p || (p.coupleId && p.coupleId !== w.coupleId)) throw new Error('Not found');
  return { ...w, p };
}

export const mark = mutation({
  args: { positionId: v.id('positions'), wantToTry: v.optional(v.boolean()), tried: v.optional(v.boolean()) },
  handler: async (ctx, a) => {
    const { user, coupleId } = await myCard(ctx, a.positionId);
    const rows = await ctx.db.query('positionMarks').withIndex('by_couple_position', (q) => q.eq('coupleId', coupleId).eq('positionId', a.positionId)).collect();
    const mine = rows.find((r) => r.userId === user._id);
    const patch = { ...(a.wantToTry !== undefined && { wantToTry: a.wantToTry }), ...(a.tried !== undefined && { tried: a.tried }) };
    if (mine) await ctx.db.patch(mine._id, patch);
    else await ctx.db.insert('positionMarks', { coupleId, userId: user._id, positionId: a.positionId, wantToTry: false, tried: false, ...patch });
  },
});

export const skipPosition = mutation({
  args: { id: v.id('positions') },
  handler: async (ctx, { id }) => {
    const { user, p } = await myCard(ctx, id);
    if (p.source === 'ai' && !p.skippedBy?.includes(user._id)) await ctx.db.patch(id, { skippedBy: [...(p.skippedBy ?? []), user._id] });
  },
});

// ---------- spicy tips ----------
export const tips = query({
  args: {},
  handler: async (ctx) => {
    const { user, coupleId } = await who(ctx);
    const out = [];
    for (const t of (await spicyTips(ctx, coupleId)).filter((t) => t.active)) {
      const vote = await ctx.db.query('tipVotes').withIndex('by_tip_user', (q) => q.eq('tipId', t._id).eq('userId', user._id)).unique();
      if (vote && vote.vote < 0) continue; // skipped tips stay gone
      out.push({ _id: t._id, text: t.text, loved: vote?.vote === 1, mine: t.createdBy === user._id });
    }
    return out;
  },
});

export const vote = mutation({
  args: { tipId: v.id('tips'), vote: v.union(v.literal(1), v.literal(-1)) },
  handler: async (ctx, a) => {
    const { user, coupleId } = await who(ctx);
    const t = await ctx.db.get(a.tipId);
    if (!t || t.pool !== 'spicy' || (t.coupleId && t.coupleId !== coupleId)) throw new Error('Not found');
    const prev = await ctx.db.query('tipVotes').withIndex('by_tip_user', (q) => q.eq('tipId', a.tipId).eq('userId', user._id)).unique();
    if (prev) await ctx.db.patch(prev._id, { vote: a.vote });
    else await ctx.db.insert('tipVotes', { tipId: a.tipId, userId: user._id, vote: a.vote });
  },
});

export const addTip = mutation({
  args: { text: v.string() },
  handler: async (ctx, { text }) => {
    const { user, coupleId } = await who(ctx);
    const clean = text.trim();
    if (!clean || clean.length > MAX_TIP) throw new Error(`Tips are 1-${MAX_TIP} characters`);
    await ctx.db.insert('tips', { pool: 'spicy', text: clean, coupleId, createdBy: user._id, active: true });
  },
});

// ---------- new cards from the home AI box (queue and endpoints: ai.ts) ----------
const kindArg = v.union(v.literal('spicyTips'), v.literal('dares'), v.literal('positions'));

type Card = { text: string[]; show: string; typed?: boolean; seen: boolean; liked: boolean; disliked: boolean };
// One view of a pool, for "how many unseen", "what did they like" and "have we had this one".
async function pool(ctx: QueryCtx, coupleId: Id<'couples'>, kind: NaughtyKind): Promise<Card[]> {
  if (kind === 'spicyTips') {
    const out: Card[] = [];
    for (const t of await spicyTips(ctx, coupleId)) {
      const votes = await ctx.db.query('tipVotes').withIndex('by_tip_user', (q) => q.eq('tipId', t._id)).take(10);
      // "Love it" is private to whoever tapped it, so no tip is ever quoted as liked.
      out.push({ text: [t.text], show: t.text, typed: !!t.createdBy, seen: votes.length > 0, liked: false, disliked: votes.some((x) => x.vote < 0) });
    }
    return out;
  }
  if (kind === 'dares') {
    const done = new Set((await completions(ctx, coupleId)).map((c) => c.challengeId));
    return (await dareDeck(ctx, coupleId)).map((c) => {
      const liked = done.has(c._id), disliked = !!c.skippedBy?.length;
      return { text: [c.title, c.description], show: c.description, liked, disliked, seen: liked || disliked };
    });
  }
  const marks = await marksOf(ctx, coupleId);
  return (await cards(ctx, coupleId)).map((p) => {
    const mine = marks.filter((m) => m.positionId === p._id), disliked = !!p.skippedBy?.length;
    const seen = disliked || mine.some((m) => m.wantToTry || m.tried);
    return { text: [p.title, p.description], show: `${p.title}: ${p.description}`, liked: likedByBoth(mine), disliked, seen };
  });
}

const lastJobs = (ctx: QueryCtx, coupleId: Id<'couples'>, kind: NaughtyKind) =>
  ctx.db.query('aiJobs').withIndex('by_couple_kind_created', (q) => q.eq('coupleId', coupleId).eq('kind', kind)).order('desc').take(20);
const open = (j: Doc<'aiJobs'>) => j.status === 'queued' || j.status === 'running';

// Only card text goes into a prompt: never a name or place, and never a tip one of them typed (it could hold either).
async function enqueue(ctx: MutationCtx, coupleId: Id<'couples'>, kind: NaughtyKind, items: Card[], manual: boolean) {
  const pick = (f: (c: Card) => boolean) => items.filter((c) => !c.typed && f(c)).map((c) => c.show).slice(0, MAX_EXAMPLES);
  await ctx.db.insert('aiJobs', {
    kind, coupleId, manual, status: 'queued', attempts: 0, createdAt: Date.now(),
    input: { liked: pick((c) => c.liked && !c.disliked), avoid: pick((c) => c.disliked) },
  });
}

/** The daily top-up (ai.ts): one job per pool that is running low and has none waiting. */
export async function refill(ctx: MutationCtx, coupleId: Id<'couples'>) {
  for (const kind of NAUGHTY_KINDS) {
    if ((await lastJobs(ctx, coupleId, kind)).some(open)) continue;
    const items = await pool(ctx, coupleId, kind);
    if (items.filter((c) => !c.seen).length < POOL_TARGET) await enqueue(ctx, coupleId, kind, items, false);
  }
}

export const askForMore = mutation({
  args: { kind: kindArg },
  handler: async (ctx, { kind }) => {
    const { coupleId } = await who(ctx);
    if (!process.env.AI_WORKER_SECRET) throw new ConvexError('The AI box is not set up yet.');
    const jobs = await lastJobs(ctx, coupleId, kind);
    if (jobs.some(open)) throw new ConvexError('New ones are already on the way.');
    const today = dublinDate(Date.now());
    if (jobs.some((j) => j.manual && j.status !== 'failed' && dublinDate(j.createdAt) === today)) throw new ConvexError('You can ask once a day. Try again tomorrow.');
    await enqueue(ctx, coupleId, kind, await pool(ctx, coupleId, kind), true);
  },
});

// For the button: is a batch waiting, and when was the last one asked for. The input is never returned (it holds private marks).
export const asked = query({
  args: { kind: kindArg },
  handler: async (ctx, { kind }) => {
    const { coupleId } = await who(ctx);
    const jobs = await lastJobs(ctx, coupleId, kind);
    return { pending: jobs.some(open), askedAt: jobs.find((j) => j.manual && j.status !== 'failed')?.createdAt ?? null };
  },
});

/** Saves a worker's reply (ai.ts). False when nothing in it was usable; repeats of cards already in the pool are dropped. */
export async function saveAi(ctx: MutationCtx, coupleId: Id<'couples'>, kind: NaughtyKind, output: unknown): Promise<boolean> {
  const items = parseItems(kind, output);
  if (!items) return false;
  const have = new Set((await pool(ctx, coupleId, kind)).flatMap((c) => c.text.map(sameKey)));
  const fresh = (...text: string[]) => {
    const keys = text.map(sameKey);
    if (keys.some((k) => have.has(k))) return false;
    keys.forEach((k) => have.add(k));
    return true;
  };
  const ai = { coupleId, source: 'ai' as const };
  if (kind === 'spicyTips') {
    for (const t of items as TipItem[]) if (fresh(t.text)) await ctx.db.insert('tips', { pool: 'spicy', active: true, text: t.text, ...ai });
  } else if (kind === 'dares') {
    for (const d of items as DareItem[]) if (fresh(d.title, d.description)) await ctx.db.insert('challenges', { deck: 'naughty', category: 'ai', ...d, ...ai });
  } else {
    for (const p of items as PositionItem[]) if (fresh(p.title, p.description)) await ctx.db.insert('positions', { ...p, ...ai });
  }
  return true;
}

// Deletes everything naughty for a couple that has unpaired, 400 writes at a time, re-scheduling itself until done.
const BATCH = 400;
export const purge = internalMutation({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }): Promise<void> => {
    const steps: ((n: number) => Promise<number>)[] = [
      async (n) => { const r = await ctx.db.query('naughtyEntries').withIndex('by_couple_date', (q) => q.eq('coupleId', coupleId)).take(n); for (const x of r) await ctx.db.delete(x._id); return r.length; },
      async (n) => { const r = await ctx.db.query('naughtyMapEntries').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).take(n); for (const x of r) await ctx.db.delete(x._id); return r.length; },
      async (n) => { const r = await ctx.db.query('challengeCompletions').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).take(n); for (const x of r) await ctx.db.delete(x._id); return r.length; },
      async (n) => { const r = await ctx.db.query('positionMarks').withIndex('by_couple_position', (q) => q.eq('coupleId', coupleId)).take(n); for (const x of r) await ctx.db.delete(x._id); return r.length; },
      async (n) => { const r = await ctx.db.query('challenges').withIndex('by_deck_couple', (q) => q.eq('deck', 'naughty').eq('coupleId', coupleId)).take(n); for (const x of r) await ctx.db.delete(x._id); return r.length; },
      async (n) => { const r = await ctx.db.query('positions').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).take(n); for (const x of r) await ctx.db.delete(x._id); return r.length; },
      async (n) => { const r = await ctx.db.query('aiJobs').withIndex('by_couple_kind_created', (q) => q.eq('coupleId', coupleId)).take(n); for (const x of r) await ctx.db.delete(x._id); return r.length; }, // stories' too
      async (n) => {
        let done = 0;
        for (const t of await ctx.db.query('tips').withIndex('by_pool_couple', (q) => q.eq('pool', 'spicy').eq('coupleId', coupleId)).take(n)) {
          for (const v of await ctx.db.query('tipVotes').withIndex('by_tip_user', (q) => q.eq('tipId', t._id)).collect()) { await ctx.db.delete(v._id); done++; }
          await ctx.db.delete(t._id); done++;
        }
        return done;
      },
      async (n) => {
        let done = 0;
        const all = await ctx.db.query('notes').withIndex('by_couple_updated', (q) => q.eq('coupleId', coupleId)).take(1000);
        for (const note of all.filter((x) => x.visibility === 'naughty').slice(0, n)) {
          for (const b of await ctx.db.query('blocks').withIndex('by_note_order', (q) => q.eq('noteId', note._id)).collect()) { await ctx.db.delete(b._id); done++; }
          for (const p of await ctx.db.query('notePins').withIndex('by_note_user', (q) => q.eq('noteId', note._id)).collect()) { await ctx.db.delete(p._id); done++; }
          await ctx.db.delete(note._id); done++;
        }
        return done;
      },
    ];
    let left = BATCH;
    for (const step of steps) {
      left -= await step(left);
      if (left <= 0) { await ctx.scheduler.runAfter(0, internal.naughty.purge, { coupleId }); return; } // maybe more
    }
  },
});
