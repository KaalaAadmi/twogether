// PG challenges and quizzes. The naughty versions live in naughty.ts; nothing here touches them.
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalMutation, mutation, query, type QueryCtx } from './_generated/server';
import { CHALLENGES, QUIZ } from './funSeed';
import { memberOf, requireUser } from './users';

const MAX_QUESTION = 140;
const MAX_OPTION = 60;
const MAX_CUSTOM = 100; // ponytail: per couple; raise or page when you hit it

async function who(ctx: QueryCtx) {
  const user = await requireUser(ctx);
  const member = await memberOf(ctx, user._id);
  if (!member) throw new Error('Pair first');
  return { user, coupleId: member.coupleId };
}

// Run once: `npx convex run fun:seed`. Safe to repeat. `{"reset":true}` re-loads the built-in questions (only before anyone has answered).
export const seed = internalMutation({
  args: { reset: v.optional(v.boolean()) },
  handler: async (ctx, { reset }) => {
    if (reset) for (const q of (await ctx.db.query('quizQuestions').take(500)).filter((q) => !q.coupleId)) await ctx.db.delete(q._id);
    if (!(await ctx.db.query('challenges').withIndex('by_deck', (q) => q.eq('deck', 'pg')).first()))
      for (const c of CHALLENGES) await ctx.db.insert('challenges', { deck: 'pg', ...c });
    const builtIn = (await ctx.db.query('quizQuestions').take(300)).some((q) => !q.coupleId);
    if (!builtIn) for (const [text, options] of QUIZ) await ctx.db.insert('quizQuestions', { text, options });
  },
});

// ---------- challenges ----------
// The client draws at random (a query can't), so it gets the whole small deck and which cards are done.
export const challenges = query({
  args: {},
  handler: async (ctx) => {
    const { coupleId } = await who(ctx);
    const deck = await ctx.db.query('challenges').withIndex('by_deck', (q) => q.eq('deck', 'pg')).take(200);
    const done = new Set((await ctx.db.query('challengeCompletions').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).take(500)).map((c) => c.challengeId));
    return deck.map((c) => ({ _id: c._id, text: c.description, context: c.context, done: done.has(c._id) }));
  },
});

// The checkbox: ticks it, or un-ticks it if it was already done.
export const toggleChallenge = mutation({
  args: { id: v.id('challenges') },
  handler: async (ctx, { id }) => {
    const { user, coupleId } = await who(ctx);
    const c = await ctx.db.get(id);
    if (!c || c.deck !== 'pg') throw new Error('Not found');
    const rows = (await ctx.db.query('challengeCompletions').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).take(500)).filter((r) => r.challengeId === id);
    if (rows.length) for (const r of rows) await ctx.db.delete(r._id);
    else await ctx.db.insert('challengeCompletions', { coupleId, challengeId: id, completedBy: user._id, at: Date.now() });
  },
});

// ---------- quiz ----------
// Each of you answers about yourself. The partner's answer stays hidden until I have answered the same question.
export const quiz = query({
  args: {},
  handler: async (ctx) => {
    const { user, coupleId } = await who(ctx);
    const all = (await ctx.db.query('quizQuestions').take(500)).filter((q) => !q.coupleId || q.coupleId === coupleId);
    const answers = await ctx.db.query('quizAnswers').withIndex('by_couple_question', (q) => q.eq('coupleId', coupleId)).take(2000);
    const mineBy = new Map(answers.filter((a) => a.userId === user._id).map((a) => [a.questionId, a.answerIndex]));
    const theirsBy = new Map(answers.filter((a) => a.userId !== user._id).map((a) => [a.questionId, a.answerIndex]));
    const nextQ = all.find((q) => !mineBy.has(q._id));
    const view = (q: (typeof all)[number]) => ({ _id: q._id, text: q.text, options: q.options, custom: !!q.coupleId });
    return {
      total: all.length,
      answered: mineBy.size,
      next: nextQ ? view(nextQ) : null,
      compare: all.filter((q) => mineBy.has(q._id)).reverse().slice(0, 30).map((q) => ({ ...view(q), mine: mineBy.get(q._id)!, theirs: theirsBy.get(q._id) ?? null })),
    };
  },
});

export const answer = mutation({
  args: { questionId: v.id('quizQuestions'), index: v.number() },
  handler: async (ctx, { questionId, index }) => {
    const { user, coupleId } = await who(ctx);
    const q = await ctx.db.get(questionId);
    if (!q || (q.coupleId && q.coupleId !== coupleId)) throw new Error('Question not found');
    if (!Number.isInteger(index) || index < 0 || index >= q.options.length) throw new Error('Pick one of the answers');
    const had = (await ctx.db.query('quizAnswers').withIndex('by_couple_question', (x) => x.eq('coupleId', coupleId).eq('questionId', questionId)).collect()).some((a) => a.userId === user._id);
    if (!had) await ctx.db.insert('quizAnswers', { coupleId, questionId, userId: user._id, answerIndex: index, at: Date.now() });
  },
});

export const addQuestion = mutation({
  args: { text: v.string(), options: v.array(v.string()) },
  handler: async (ctx, a) => {
    const { user, coupleId } = await who(ctx);
    const text = a.text.trim();
    const options = a.options.map((o) => o.trim()).filter(Boolean);
    if (!text || text.length > MAX_QUESTION) throw new Error(`Question must be 1-${MAX_QUESTION} characters`);
    if (options.length < 2 || options.length > 4 || options.some((o) => o.length > MAX_OPTION)) throw new Error(`Give 2-4 answers of up to ${MAX_OPTION} characters`);
    const mineCount = (await ctx.db.query('quizQuestions').take(500)).filter((q) => q.coupleId === coupleId).length;
    if (mineCount >= MAX_CUSTOM) throw new Error('You have used all your custom questions');
    await ctx.db.insert('quizQuestions', { text, options, coupleId, createdBy: user._id });
  },
});

// Unpair: removes this couple's quiz answers and custom questions (completions go with the naughty purge).
const BATCH = 300;
export const purge = internalMutation({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }): Promise<void> => {
    const answers = await ctx.db.query('quizAnswers').withIndex('by_couple_question', (q) => q.eq('coupleId', coupleId)).take(BATCH);
    for (const a of answers) await ctx.db.delete(a._id);
    if (answers.length === BATCH) return void (await ctx.scheduler.runAfter(0, internal.fun.purge, { coupleId }));
    for (const q of (await ctx.db.query('quizQuestions').take(500)).filter((x) => x.coupleId === coupleId)) await ctx.db.delete(q._id);
  },
});
