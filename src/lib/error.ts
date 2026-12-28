import { ConvexError } from 'convex/values';

/** A message safe to show: our own ConvexError text, else a generic retry line. */
export const msg = (e: unknown) => (e instanceof ConvexError && typeof e.data === 'string' ? e.data : 'Something went wrong. Check your connection and try again.');
