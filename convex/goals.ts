import { v } from 'convex/values';
import { internal } from './_generated/api';
import { mutation, query } from './_generated/server';
import { firstTime } from './once';
import { goalView, mine, need } from './notes';
import { cleanGoal, MAX_AMOUNT, validDate } from './rules';
import { memberOf, requireUser } from './users';

const kind = v.union(v.literal('amount'), v.literal('checklist'), v.literal('deadline'));

export const create = mutation({
  args: { goalType: kind, title: v.string(), target: v.optional(v.number()), unit: v.optional(v.string()), dueDate: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) throw new Error('Pair first');
    const g = cleanGoal(a);
    if (typeof g === 'string') throw new Error(g);
    const now = Date.now();
    const noteId = await ctx.db.insert('notes', { coupleId: member.coupleId, ownerId: user._id, visibility: 'shared', kind: 'goal', title: g.title, archived: false, createdAt: now, updatedAt: now });
    await ctx.db.insert('goals', { noteId, goalType: a.goalType, ...(g.target !== undefined && { target: g.target }), ...(g.unit && { unit: g.unit }), ...(g.dueDate && { dueDate: g.dueDate }) });
    if (g.dueDate) await ctx.scheduler.runAfter(0, internal.milestones.publish, { coupleId: member.coupleId });
    return noteId;
  },
});

// Change or clear (no dueDate) a goal's date. Its Google Calendar event follows via milestones.publish, retried hourly.
export const setDueDate = mutation({
  args: { id: v.id('notes'), dueDate: v.optional(v.string()) },
  handler: async (ctx, { id, dueDate }) => {
    const { note } = await need(ctx, id);
    const goal = await ctx.db.query('goals').withIndex('by_note', (q) => q.eq('noteId', id)).unique();
    if (note.kind !== 'goal' || !goal || goal.goalType === 'checklist') throw new Error('This goal has no date');
    if (dueDate === undefined ? goal.goalType === 'deadline' : !validDate(dueDate)) throw new Error('Pick a valid date');
    if (dueDate === goal.dueDate) return;
    await ctx.db.patch(goal._id, { dueDate, ...(goal.googleEventId && { eventDirty: true }) });
    await ctx.db.patch(id, { updatedAt: Date.now() });
    await ctx.scheduler.runAfter(0, internal.milestones.publish, { coupleId: note.coupleId });
  },
});

export const get = query({
  args: { id: v.id('notes') },
  handler: async (ctx, { id }) => {
    const r = await mine(ctx, id);
    if (!r || r.note.kind !== 'goal') return null;
    const blocks = (await ctx.db.query('blocks').withIndex('by_note_order', (q) => q.eq('noteId', id)).take(300)).filter((b) => !b.deleted);
    const view = await goalView(ctx, r.note, blocks);
    if (!view) return null;
    return {
      title: r.note.title,
      color: r.note.color ?? null,
      stats: view.stats,
      tasks: view.tasks.map((b) => ({ _id: b._id, text: b.text, checked: b.checked })),
      contributions: view.contributions.map((c) => ({ _id: c._id, amount: c.amount, at: c.at, mine: c.userId === r.user._id })),
    };
  },
});

export const contribute = mutation({
  args: { id: v.id('notes'), amount: v.number(), clientId: v.optional(v.string()) },
  handler: async (ctx, { id, amount, clientId }) => {
    const { user, note } = await need(ctx, id);
    if (!(await firstTime(ctx, user._id, clientId))) return;
    const goal = await ctx.db.query('goals').withIndex('by_note', (q) => q.eq('noteId', id)).unique();
    if (note.kind !== 'goal' || goal?.goalType !== 'amount') throw new Error('Not an amount goal');
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) throw new Error('Enter an amount above 0');
    await ctx.db.insert('goalContributions', { goalId: goal._id, userId: user._id, amount: Math.round(amount * 100) / 100, at: Date.now() });
    await ctx.db.patch(id, { updatedAt: Date.now() });
  },
});

// For fixing a typo. Either of you can remove an entry.
export const removeContribution = mutation({
  args: { id: v.id('goalContributions') },
  handler: async (ctx, { id }) => {
    const c = await ctx.db.get(id);
    if (!c) return;
    const goal = await ctx.db.get(c.goalId);
    if (!goal) return;
    const { note } = await need(ctx, goal.noteId);
    await ctx.db.delete(id);
    await ctx.db.patch(note._id, { updatedAt: Date.now() });
  },
});
