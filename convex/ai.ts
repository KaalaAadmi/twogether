// The queue the worker on the home AI box pulls from (endpoints in http.ts). The box never accepts connections: it asks for
// the oldest job, runs the prompt on its own model and posts the reply back. Nothing here logs or pushes content.
import { v } from 'convex/values';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { internalMutation, query, type MutationCtx } from './_generated/server';
import { afterFailure, cloudFallbackDue, isStale, MAX_ATTEMPTS, naughtyPrompt, parseStoryJson, STALE_MS } from './aiRules';
import { refill, saveAi } from './naughty';
import { readSeconds, storyPrompt } from './rules';
import { requireUser } from './users';

async function heartbeat(ctx: MutationCtx) {
  const row = await ctx.db.query('aiWorker').first();
  if (row) await ctx.db.patch(row._id, { lastSeenAt: Date.now() });
  else await ctx.db.insert('aiWorker', { lastSeenAt: Date.now() });
}

// For Settings › AI box. The phone decides online or offline (a query must not read the clock).
export const status = query({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    return { lastSeenAt: (await ctx.db.query('aiWorker').first())?.lastSeenAt ?? null };
  },
});

async function fail(ctx: MutationCtx, job: Doc<'aiJobs'>, error: string) {
  const status = afterFailure(job.attempts);
  await ctx.db.patch(job._id, { status, error, ...(status === 'failed' && { finishedAt: Date.now() }) });
}

// Marks a job running, and books its own timeout: it must come back even if the box never calls again.
async function start(ctx: MutationCtx, job: Doc<'aiJobs'>, attempts = job.attempts + 1) {
  await ctx.db.patch(job._id, { status: 'running', attempts, startedAt: Date.now() });
  await ctx.scheduler.runAfter(STALE_MS, internal.ai.expire, { id: job._id });
}

export const expire = internalMutation({
  args: { id: v.id('aiJobs') },
  handler: async (ctx, { id }) => {
    const job = await ctx.db.get(id);
    if (job && isStale(job, Date.now())) await fail(ctx, job, 'timed out');
  },
});

const coupleActive = async (ctx: MutationCtx, id: Id<'couples'>) => (await ctx.db.get(id))?.status === 'active';

export const claim = internalMutation({
  args: {},
  handler: async (ctx): Promise<{ id: Id<'aiJobs'>; kind: Doc<'aiJobs'>['kind']; input: Doc<'aiJobs'>['input']; prompt: string } | null> => {
    await heartbeat(ctx);
    for (const job of await ctx.db.query('aiJobs').withIndex('by_status_created', (q) => q.eq('status', 'queued')).take(20)) {
      if (!(await coupleActive(ctx, job.coupleId))) { await ctx.db.delete(job._id); continue; }
      await start(ctx, job);
      const prompt = job.kind === 'story'
        ? storyPrompt({ names: job.input.names ?? [], memories: job.input.memories ?? [] }, true)
        : naughtyPrompt(job.kind, job.input);
      return { id: job._id, kind: job.kind, input: job.input, prompt };
    }
    return null;
  },
});

export const claimForCloud = internalMutation({
  args: { id: v.id('aiJobs'), hasKey: v.boolean() },
  handler: async (ctx, { id, hasKey }): Promise<Doc<'aiJobs'>['input'] | null> => {
    const job = await ctx.db.get(id);
    if (!job || !cloudFallbackDue(job, Date.now(), hasKey) || !(await coupleActive(ctx, job.coupleId))) return null;
    // The cloud gets one go and it is the last: if it fails, the app must say so, not wait on a box that may never come.
    await start(ctx, job, MAX_ATTEMPTS);
    return job.input;
  },
});

// A reply for a job that is gone (unpaired) or no longer running (a repeat, or too late) is dropped.
export const complete = internalMutation({
  args: { id: v.string(), ok: v.boolean(), output: v.optional(v.string()), error: v.optional(v.string()), fromWorker: v.optional(v.boolean()) },
  handler: async (ctx, a): Promise<'saved' | 'rejected' | 'ignored'> => {
    if (a.fromWorker) await heartbeat(ctx);
    const jobId = ctx.db.normalizeId('aiJobs', a.id);
    const job = jobId && (await ctx.db.get(jobId));
    if (!job || job.status !== 'running' || !(await coupleActive(ctx, job.coupleId))) return 'ignored';
    if (!a.ok) { await fail(ctx, job, (a.error ?? 'worker error').slice(0, 200)); return 'rejected'; }
    let output: unknown = null;
    try { output = JSON.parse(a.output ?? ''); } catch {} // stays null: rejected below
    let storyId: Id<'stories'> | undefined;
    if (job.kind === 'story') {
      const story = parseStoryJson(output);
      if (story) storyId = await ctx.db.insert('stories', { coupleId: job.coupleId, kind: 'generated', ...story, seconds: readSeconds(story.text), createdBy: job.userId!, createdAt: Date.now() });
    }
    const ok = job.kind === 'story' ? !!storyId : await saveAi(ctx, job.coupleId, job.kind, output);
    if (!ok) { await fail(ctx, job, 'invalid output'); return 'rejected'; }
    await ctx.db.patch(job._id, { status: 'done', finishedAt: Date.now(), error: undefined, storyId });
    return 'saved';
  },
});

// Daily: top up each couple's naughty pools, one transaction per couple.
export const daily = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (!process.env.AI_WORKER_SECRET) return; // no box, no queue
    for (const c of await ctx.db.query('couples').collect()) if (c.status === 'active') await ctx.scheduler.runAfter(0, internal.ai.topUp, { coupleId: c._id });
  },
});

export const topUp = internalMutation({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }) => {
    if (await coupleActive(ctx, coupleId)) await refill(ctx, coupleId);
  },
});
