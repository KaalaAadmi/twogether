import { v } from 'convex/values';
import type { Id } from './_generated/dataModel';
import { internalMutation, type MutationCtx } from './_generated/server';

const KEEP_MS = 7 * 24 * 60 * 60_000;

/** True the first time a client-generated id is seen. A replayed offline mutation (same id) returns false, so it is skipped, not doubled. */
export async function firstTime(ctx: MutationCtx, userId: Id<'users'>, clientId: string | undefined) {
  if (clientId === undefined) return true;
  if (clientId.length > 64) throw new Error('Bad id');
  const seen = await ctx.db.query('appliedMutations').withIndex('by_client_id', (q) => q.eq('clientMutationId', clientId)).first();
  if (seen) return false;
  await ctx.db.insert('appliedMutations', { clientMutationId: clientId, userId, at: Date.now() });
  return true;
}

// ponytail: 7 days is longer than any phone stays offline with the app closed; at most 200 ids a run.
export const prune = internalMutation({
  args: {},
  handler: async (ctx) => {
    for (const r of await ctx.db.query('appliedMutations').withIndex('by_at', (q) => q.lt('at', Date.now() - KEEP_MS)).take(200)) await ctx.db.delete(r._id);
  },
});
