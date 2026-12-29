// Everything naughty is served from here and nowhere else (see notes.ts `mine`/`list`, which refuse these rows).
// Nothing here pushes, writes to Google, or logs content. unpair deletes it all.
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { cleanPlace } from './countries';
import type { Doc } from './_generated/dataModel';
import { internalMutation, mutation, query, type QueryCtx } from './_generated/server';
import { CHALLENGES, POSITIONS, TIPS } from './naughtySeed';
import { addDays, dublinDate, validDate } from './rules';
import { memberOf, requireUser } from './users';

const MAX_PER_DAY = 20;
const MAX_TITLE = 80;
const MAX_BODY = 5000;
const MAX_TIP = 200;
const MAX_NOTES = 100;
const WEEKS = 53;

async function who(ctx: QueryCtx) {
  const user = await requireUser(ctx);
  const member = await memberOf(ctx, user._id);
  if (!member) throw new Error('Pair first');
  return { user, coupleId: member.coupleId };
}

// Run once: `npx convex run naughty:seed`. Safe to repeat.
export const seed = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (!(await ctx.db.query('challenges').withIndex('by_deck', (q) => q.eq('deck', 'naughty')).first()))
      for (const c of CHALLENGES) await ctx.db.insert('challenges', { deck: 'naughty', ...c });
    if (!(await ctx.db.query('positions').first())) for (const p of POSITIONS) await ctx.db.insert('positions', p);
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
    const { coupleId } = await who(ctx);
    const deck = await ctx.db.query('challenges').withIndex('by_deck', (q) => q.eq('deck', 'naughty')).take(200);
    const done = new Set((await ctx.db.query('challengeCompletions').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).take(500)).map((c) => c.challengeId));
    return deck.map((c) => ({ _id: c._id, text: c.description, context: c.context, done: done.has(c._id) }));
  },
});

export const completeDare = mutation({
  args: { id: v.id('challenges') },
  handler: async (ctx, { id }) => {
    const { user, coupleId } = await who(ctx);
    const c = await ctx.db.get(id);
    if (!c || c.deck !== 'naughty') throw new Error('Not found');
    const rows = await ctx.db.query('challengeCompletions').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).take(500);
    if (!rows.some((r) => r.challengeId === id)) await ctx.db.insert('challengeCompletions', { coupleId, challengeId: id, completedBy: user._id, at: Date.now() });
  },
});

// ---------- position library ----------
// `match` is only ever true when I marked it too, so it can't reveal a pick I haven't made myself.
export const positions = query({
  args: {},
  handler: async (ctx) => {
    const { user, coupleId } = await who(ctx);
    const all = await ctx.db.query('positions').take(300);
    const marks = await ctx.db.query('positionMarks').collect().then((m) => m.filter((x) => x.coupleId === coupleId));
    return all.map((p) => {
      const mine = marks.find((m) => m.positionId === p._id && m.userId === user._id);
      const theirs = marks.find((m) => m.positionId === p._id && m.userId !== user._id);
      return {
        _id: p._id, title: p.title, description: p.description, difficulty: p.difficulty,
        want: !!mine?.wantToTry, match: !!mine?.wantToTry && !!theirs?.wantToTry, tried: !!mine?.tried || !!theirs?.tried,
      };
    });
  },
});

export const mark = mutation({
  args: { positionId: v.id('positions'), wantToTry: v.optional(v.boolean()), tried: v.optional(v.boolean()) },
  handler: async (ctx, a) => {
    const { user, coupleId } = await who(ctx);
    if (!(await ctx.db.get(a.positionId))) throw new Error('Not found');
    const rows = await ctx.db.query('positionMarks').withIndex('by_couple_position', (q) => q.eq('coupleId', coupleId).eq('positionId', a.positionId)).collect();
    const mine = rows.find((r) => r.userId === user._id);
    const patch = { ...(a.wantToTry !== undefined && { wantToTry: a.wantToTry }), ...(a.tried !== undefined && { tried: a.tried }) };
    if (mine) await ctx.db.patch(mine._id, patch);
    else await ctx.db.insert('positionMarks', { coupleId, userId: user._id, positionId: a.positionId, wantToTry: false, tried: false, ...patch });
  },
});

// ---------- spicy tips ----------
export const tips = query({
  args: {},
  handler: async (ctx) => {
    const { user, coupleId } = await who(ctx);
    const all = await ctx.db.query('tips').withIndex('by_pool', (q) => q.eq('pool', 'spicy')).take(500);
    const out = [];
    for (const t of all.filter((t) => t.active && (!t.coupleId || t.coupleId === coupleId))) {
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
      async (n) => {
        let done = 0;
        for (const t of (await ctx.db.query('tips').withIndex('by_pool', (q) => q.eq('pool', 'spicy')).take(500)).filter((t) => t.coupleId === coupleId).slice(0, n)) {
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
