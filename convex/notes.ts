import { v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { internal } from './_generated/api';
import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { firstTime } from './once';
import { NOTE_COLORS, splitLines, splitLink } from './rules';
import { memberOf, requireUser } from './users';

const MAX_TITLE = 80;
const MAX_TEXT = 500;
const MAX_BODY = 5000; // a note's whole text
const MAX_CONTRIBS = 500; // ponytail: a goal's total and log read at most 500 contributions
const MAX_BLOCKS = 300; // ponytail: one note holds at most 300 items; paginate if a list ever outgrows it

// The note if it belongs to my couple and I may see it (shared, or private and mine). Naughty notes are never served here.
export async function mine(ctx: QueryCtx, id: Id<'notes'>) {
  const user = await requireUser(ctx);
  const member = await memberOf(ctx, user._id);
  const note = await ctx.db.get(id);
  if (!member || !note || note.coupleId !== member.coupleId || note.archived) return null;
  if (note.visibility === 'naughty' || (note.visibility === 'private' && note.ownerId !== user._id)) return null;
  return { user, member, note };
}

export async function need(ctx: MutationCtx, id: Id<'notes'>) {
  const r = await mine(ctx, id);
  if (!r) throw new Error('Note not found');
  return r;
}

export const liveBlocks = async (ctx: QueryCtx, noteId: Id<'notes'>) =>
  (await ctx.db.query('blocks').withIndex('by_note_order', (q) => q.eq('noteId', noteId)).take(MAX_BLOCKS)).filter((b) => !b.deleted);

const touch = (ctx: MutationCtx, note: Doc<'notes'>) => ctx.db.patch(note._id, { updatedAt: Date.now() });

// Fixed-width so lexicographic order = insertion order; `i` keeps several inserts in one ms in order.
const nextOrder = (i = 0) => String(Date.now()).padStart(16, '0') + String(i).padStart(4, '0');

// What this person may see of a block. A wishlist's "bought" mark is hidden from the person who wished for it:
// they get checked=false always, the partner gets checked=bought.
const shown = (note: Doc<'notes'>, me: Id<'users'>, b: Doc<'blocks'>) => ({
  checked: note.kind === 'wishlist' ? note.ownerId !== me && !!b.boughtBy : b.checked,
  url: b.url ?? null,
});

// Raw numbers for a goal's progress; the client turns them into a ring and label (so "days left" never goes stale).
export async function goalView(ctx: QueryCtx, note: Doc<'notes'>, blocks: Doc<'blocks'>[]) {
  const goal = await ctx.db.query('goals').withIndex('by_note', (q) => q.eq('noteId', note._id)).unique();
  if (!goal) return null;
  const contributions = await ctx.db.query('goalContributions').withIndex('by_goal_time', (q) => q.eq('goalId', goal._id)).order('desc').take(MAX_CONTRIBS);
  const tasks = blocks.filter((b) => b.type === 'check');
  const stats = {
    goalType: goal.goalType, target: goal.target ?? null, unit: goal.unit ?? null, dueDate: goal.dueDate ?? null, createdAt: note.createdAt,
    sum: contributions.reduce((t, c) => t + c.amount, 0), done: tasks.filter((b) => b.checked).length, total: tasks.length,
  };
  return { goal, contributions, tasks, stats };
}

const joined = (blocks: Doc<'blocks'>[]) => blocks.map((b) => b.text).join('\n');

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) return [];
    const notes = await ctx.db.query('notes').withIndex('by_couple_updated', (q) => q.eq('coupleId', member.coupleId)).order('desc').take(100);
    const pins = await ctx.db.query('notePins').withIndex('by_user', (q) => q.eq('userId', user._id)).take(100);
    const pinned = new Set(pins.map((p) => p.noteId));
    const visible = notes.filter((n) => !n.archived && n.visibility !== 'naughty' && (n.visibility === 'shared' || n.ownerId === user._id));
    const out = [];
    for (const n of visible) {
      const blocks = await liveBlocks(ctx, n._id);
      const view = n.kind === 'goal' ? await goalView(ctx, n, blocks) : null;
      out.push({
        _id: n._id, kind: n.kind, title: n.title, color: n.color ?? null, private: n.visibility === 'private', pinned: pinned.has(n._id), updatedAt: n.updatedAt,
        preview: n.kind === 'note'
          ? blocks.length ? [{ type: 'text' as const, text: joined(blocks).slice(0, 300), checked: false }] : []
          : n.kind === 'goal' ? [] : blocks.slice(0, 4).map((b) => ({ type: b.type, text: b.text, checked: shown(n, user._id, b).checked })),
        left: blocks.filter((b) => b.type === 'check' && !shown(n, user._id, b).checked).length,
        total: blocks.length,
        goal: view?.stats ?? null,
      });
    }
    return out;
  },
});

export const get = query({
  args: { id: v.id('notes') },
  handler: async (ctx, { id }) => {
    const r = await mine(ctx, id);
    if (!r) return null;
    const pin = await ctx.db.query('notePins').withIndex('by_note_user', (q) => q.eq('noteId', id).eq('userId', r.user._id)).unique();
    const blocks = await liveBlocks(ctx, id);
    return {
      kind: r.note.kind, title: r.note.title, color: r.note.color ?? null, private: r.note.visibility === 'private', pinned: !!pin, isOwner: r.note.ownerId === r.user._id,
      blocks: blocks.map((b) => ({ _id: b._id, type: b.type, text: b.text, ...shown(r.note, r.user._id, b) })),
    };
  },
});

export const create = mutation({
  args: { kind: v.union(v.literal('note'), v.literal('list'), v.literal('wishlist')) },
  handler: async (ctx, { kind }) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) throw new Error('Pair first');
    const now = Date.now();
    return ctx.db.insert('notes', { coupleId: member.coupleId, ownerId: user._id, visibility: 'shared', kind, title: '', archived: false, createdAt: now, updatedAt: now });
  },
});

export const setTitle = mutation({
  args: { id: v.id('notes'), title: v.string() },
  handler: async (ctx, { id, title }) => {
    await need(ctx, id);
    await ctx.db.patch(id, { title: title.trim().slice(0, MAX_TITLE), updatedAt: Date.now() });
  },
});

// Only the owner can flip shared/private (a private note is invisible to the partner).
export const setPrivate = mutation({
  args: { id: v.id('notes'), private: v.boolean() },
  handler: async (ctx, a) => {
    const { user, note } = await need(ctx, a.id);
    if (note.ownerId !== user._id) throw new Error('Only the owner can change this');
    if (note.kind !== 'note' && note.kind !== 'list') throw new Error('Always shared');
    await ctx.db.patch(a.id, { visibility: a.private ? 'private' : 'shared', updatedAt: Date.now() });
  },
});

// Either of you can colour a shared note or goal; null clears it.
export const setColor = mutation({
  args: { id: v.id('notes'), color: v.union(v.string(), v.null()) },
  handler: async (ctx, a) => {
    await need(ctx, a.id);
    if (a.color !== null && !NOTE_COLORS.includes(a.color)) throw new Error('Unknown colour');
    await ctx.db.patch(a.id, { color: a.color ?? undefined });
  },
});

// Pins are per person.
export const togglePin = mutation({
  args: { id: v.id('notes') },
  handler: async (ctx, { id }) => {
    const { user } = await need(ctx, id);
    const pin = await ctx.db.query('notePins').withIndex('by_note_user', (q) => q.eq('noteId', id).eq('userId', user._id)).unique();
    if (pin) await ctx.db.delete(pin._id);
    else await ctx.db.insert('notePins', { noteId: id, userId: user._id, pinnedAt: Date.now() });
  },
});

export const archive = mutation({
  args: { id: v.id('notes') },
  handler: async (ctx, { id }) => {
    const { note } = await need(ctx, id);
    await ctx.db.patch(id, { archived: true, updatedAt: Date.now() });
    if (note.kind === 'goal') await ctx.scheduler.runAfter(0, internal.milestones.publish, { coupleId: note.coupleId }); // removes its Google event
  },
});

// A note is one free-text body (Google Keep style), stored as a single text block.
export const setBody = mutation({
  args: { id: v.id('notes'), text: v.string() },
  handler: async (ctx, { id, text }) => {
    const { user, member, note } = await need(ctx, id);
    if (note.kind !== 'note') throw new Error('Not a note');
    if (text.length > MAX_BODY) throw new Error(`Notes can be up to ${MAX_BODY} characters`);
    const [first, ...rest] = await liveBlocks(ctx, id);
    const now = Date.now();
    const gone = { deleted: true, updatedAt: now, updatedBy: user._id };
    for (const b of rest) await ctx.db.patch(b._id, gone);
    if (!text.trim()) {
      if (first) await ctx.db.patch(first._id, gone);
    } else if (first) {
      await ctx.db.patch(first._id, { type: 'text', text, checked: false, updatedAt: now, updatedBy: user._id });
    } else {
      await ctx.db.insert('blocks', { noteId: id, coupleId: member.coupleId, order: nextOrder(), type: 'text', text, checked: false, deleted: false, updatedAt: now, updatedBy: user._id });
    }
    await touch(ctx, note);
  },
});

// Note -> list: one unticked item per line. List -> note: items become lines (ticks are dropped).
export const convert = mutation({
  args: { id: v.id('notes') },
  handler: async (ctx, { id }) => {
    const { user, member, note } = await need(ctx, id);
    if (note.kind !== 'note' && note.kind !== 'list') throw new Error('Cannot convert this');
    const blocks = await liveBlocks(ctx, id);
    const now = Date.now();
    for (const b of blocks) await ctx.db.patch(b._id, { deleted: true, updatedAt: now, updatedBy: user._id });
    const base = { noteId: id, coupleId: member.coupleId, checked: false, deleted: false, updatedAt: now, updatedBy: user._id };
    if (note.kind === 'note') {
      const lines = splitLines(joined(blocks), MAX_TEXT).slice(0, MAX_BLOCKS);
      for (const [i, text] of lines.entries()) await ctx.db.insert('blocks', { ...base, order: nextOrder(i), type: 'check', text });
    } else {
      const text = joined(blocks).slice(0, MAX_BODY);
      if (text) await ctx.db.insert('blocks', { ...base, order: nextOrder(), type: 'text', text });
    }
    await ctx.db.patch(id, { kind: note.kind === 'note' ? 'list' : 'note', updatedAt: now });
  },
});

export const addBlock = mutation({
  args: { noteId: v.id('notes'), type: v.union(v.literal('text'), v.literal('check')), text: v.string(), clientId: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const { user, member, note } = await need(ctx, a.noteId);
    if (!(await firstTime(ctx, user._id, a.clientId))) return;
    const text = a.text.trim();
    if (!text || text.length > MAX_TEXT) throw new Error(`Text must be 1-${MAX_TEXT} characters`);
    if ((await liveBlocks(ctx, a.noteId)).length >= MAX_BLOCKS) throw new Error('This note is full');
    // Only the wisher adds to a wishlist (the partner would otherwise surprise them with ideas), and links are checked.
    if (note.kind === 'wishlist' && note.ownerId !== user._id) throw new Error('Only the owner can add wishes');
    if (note.kind === 'goal' && (await ctx.db.query('goals').withIndex('by_note', (q) => q.eq('noteId', note._id)).unique())?.goalType !== 'checklist') throw new Error('This goal has no tasks');
    const link = note.kind === 'wishlist' ? splitLink(text) : { text };
    await ctx.db.insert('blocks', { noteId: a.noteId, coupleId: member.coupleId, order: nextOrder(), type: a.type, text: link.text, ...(link.url ? { url: link.url } : {}), checked: false, deleted: false, updatedAt: Date.now(), updatedBy: user._id });
    await touch(ctx, note);
  },
});

// Last edit wins per block.
export const editBlock = mutation({
  args: { id: v.id('blocks'), text: v.optional(v.string()), checked: v.optional(v.boolean()) },
  handler: async (ctx, a) => {
    const b = await ctx.db.get(a.id);
    if (!b) return;
    const { user, note } = await need(ctx, b.noteId);
    if (note.kind === 'wishlist' && (note.ownerId !== user._id || a.checked !== undefined)) throw new Error('Not allowed'); // bought has its own mutation
    const patch: Partial<Doc<'blocks'>> = { updatedAt: Date.now(), updatedBy: user._id };
    if (a.text !== undefined) {
      const text = a.text.trim();
      if (text.length > MAX_TEXT) throw new Error(`Text must be at most ${MAX_TEXT} characters`);
      if (!text) patch.deleted = true; // emptying a line removes it
      else if (note.kind === 'wishlist') Object.assign(patch, splitLink(text));
      else patch.text = text;
    }
    if (a.checked !== undefined) patch.checked = a.checked;
    await ctx.db.patch(a.id, patch);
    await touch(ctx, note);
  },
});

export const clearTicked = mutation({
  args: { id: v.id('notes') },
  handler: async (ctx, { id }) => {
    const { user, note } = await need(ctx, id);
    for (const b of await liveBlocks(ctx, id)) if (b.type === 'check' && b.checked) await ctx.db.patch(b._id, { deleted: true, updatedAt: Date.now(), updatedBy: user._id });
    await touch(ctx, note);
  },
});

// Partner marks a wish bought. The wisher never gets this flag back (see `shown`).
export const setBought = mutation({
  args: { id: v.id('blocks'), bought: v.boolean() },
  handler: async (ctx, a) => {
    const b = await ctx.db.get(a.id);
    if (!b) return;
    const { user, note } = await need(ctx, b.noteId);
    if (note.kind !== 'wishlist' || note.ownerId === user._id) throw new Error('Not allowed');
    await ctx.db.patch(a.id, { boughtBy: a.bought ? user._id : undefined, updatedAt: Date.now(), updatedBy: user._id });
  },
});
