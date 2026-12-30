// Live sharing: "15 min / 1 h" or "until I arrive". The sharer's phone switches to high accuracy while a session is open (src/tasks/location.ts).
import { v } from 'convex/values';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { arrived, etaMin, haversineM, liveEndsAt, type Point } from './rules';
import { currentUser, memberOf, requireUser } from './users';

type Session = Doc<'liveSessions'>;

const openFor = (ctx: QueryCtx, coupleId: Id<'couples'>) =>
  ctx.db.query('liveSessions').withIndex('by_couple_ended', (q) => q.eq('coupleId', coupleId).eq('endedAt', undefined)).take(10);

/** Closes a session and tells the watcher's Live Activity. `done` = they got there. */
export async function finish(ctx: MutationCtx, s: Session, done = false) {
  if (s.endedAt) return;
  await ctx.db.patch(s._id, { endedAt: Date.now(), ...(done ? { etaMin: 0 } : {}) });
  await ctx.scheduler.runAfter(0, internal.apns.ended, { id: s._id });
  await ctx.scheduler.runAfter(0, internal.push.livePing, { id: s._id });
}

export const start = mutation({
  args: { mode: v.union(v.literal('timed'), v.literal('onMyWay')), minutes: v.optional(v.number()), destinationPlaceId: v.optional(v.id('places')) },
  handler: async (ctx, a): Promise<void> => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) throw new Error('Pair first');
    const now = Date.now();
    const endsAt = liveEndsAt(a.mode, a.minutes, now);
    if (endsAt === null) throw new Error('Pick 15 minutes or 1 hour');
    const place = a.mode === 'onMyWay' && a.destinationPlaceId ? await ctx.db.get(a.destinationPlaceId) : null;
    if (a.mode === 'onMyWay' && (!place || place.userId !== user._id)) throw new Error('Pick one of your saved places');
    for (const s of await openFor(ctx, member.coupleId)) if (s.userId === user._id) await finish(ctx, s);
    const me = await ctx.db.query('latestLocations').withIndex('by_user', (q) => q.eq('userId', user._id)).unique();
    const startM = place && me ? haversineM(me, place) : undefined;
    const id = await ctx.db.insert('liveSessions', {
      userId: user._id, coupleId: member.coupleId, mode: a.mode, destinationPlaceId: place?._id,
      startedAt: now, endsAt, startM, distanceM: startM,
    });
    await ctx.scheduler.runAt(endsAt, internal.live.expire, { id });
    await ctx.scheduler.runAfter(0, internal.apns.started, { id });
    await ctx.scheduler.runAfter(0, internal.push.livePing, { id });
  },
});

export const stop = mutation({
  args: {},
  handler: async (ctx): Promise<void> => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) return;
    for (const s of await openFor(ctx, member.coupleId)) if (s.userId === user._id) await finish(ctx, s);
  },
});

/** Scheduled for `endsAt` when a session starts. A no-op if it already ended. */
export const expire = internalMutation({
  args: { id: v.id('liveSessions') },
  handler: async (ctx, { id }): Promise<void> => {
    const s = await ctx.db.get(id);
    if (s && !s.endedAt) await finish(ctx, s);
  },
});

/** Called for every accepted upload: closes the session on arrival and refreshes distance / ETA. */
export async function trackLive(ctx: MutationCtx, userId: Id<'users'>, coupleId: Id<'couples'>, prev: Point | undefined, latest: Point) {
  const s = (await openFor(ctx, coupleId)).find((x) => x.userId === userId);
  if (!s || s.mode !== 'onMyWay' || !s.destinationPlaceId) return;
  const place = await ctx.db.get(s.destinationPlaceId);
  if (!place) return finish(ctx, s);
  const d = haversineM(latest, place);
  if (arrived(d, place.radiusM)) return finish(ctx, s, true);
  const dt = prev ? latest.recordedAt - prev.recordedAt : 0;
  const inst = prev && dt >= 1000 ? haversineM(prev, latest) / (dt / 1000) : s.speedMs;
  const speedMs = inst === undefined ? undefined : s.speedMs === undefined ? inst : (s.speedMs + inst) / 2;
  await ctx.db.patch(s._id, { distanceM: d, speedMs, etaMin: speedMs === undefined ? undefined : etaMin(d, speedMs) });
  // Fixes come every 5 to 10 s; tell the watcher's phone only when the distance really moved.
  if (s.distanceM === undefined || Math.abs(s.distanceM - d) >= 25) {
    await ctx.scheduler.runAfter(0, internal.apns.update, { id: s._id });
    await ctx.scheduler.runAfter(0, internal.push.livePing, { id: s._id });
  }
}

/** The geofence "arrived" alert for the destination also ends the share. */
export async function arriveAt(ctx: MutationCtx, userId: Id<'users'>, coupleId: Id<'couples'>, placeId: Id<'places'>) {
  for (const s of await openFor(ctx, coupleId)) if (s.userId === userId && s.destinationPlaceId === placeId) await finish(ctx, s, true);
}

/** True while this phone (by upload key) has a session open. The upload reply carries it so the phone can drop back to normal accuracy. */
export const sharing = internalQuery({
  args: { uploadKeyHash: v.string() },
  handler: async (ctx, { uploadKeyHash }) => {
    const device = await ctx.db.query('devices').withIndex('by_upload_key', (q) => q.eq('uploadKeyHash', uploadKeyHash)).unique();
    const member = device && (await memberOf(ctx, device.userId));
    return !!member && (await openFor(ctx, member.coupleId)).some((s) => s.userId === device.userId);
  },
});

const view = async (ctx: QueryCtx, s: Session | undefined) => {
  if (!s) return null;
  const place = s.destinationPlaceId ? await ctx.db.get(s.destinationPlaceId) : null;
  return { mode: s.mode, endsAt: s.endsAt ?? null, dest: place?.name ?? null, destLat: place?.lat ?? null, destLng: place?.lng ?? null, distanceM: s.distanceM ?? null, etaMin: s.etaMin ?? null, startM: s.startM ?? null };
};

/** Both people's open sessions, for the Map banner and card. */
export const status = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) return null;
    const open = await openFor(ctx, member.coupleId);
    return { mine: await view(ctx, open.find((s) => s.userId === user._id)), theirs: await view(ctx, open.find((s) => s.userId !== user._id)) };
  },
});

// This phone's Live Activity tokens (iOS). Hex only: they go straight into an APNs URL.
export const setTokens = mutation({
  args: { start: v.optional(v.string()), activity: v.optional(v.string()) },
  handler: async (ctx, { start, activity }): Promise<void> => {
    const user = await currentUser(ctx);
    if (!user) return; // a launch-time race: the phone sends again once signed in
    const ok = (t?: string) => t === undefined || /^[0-9a-f]{32,400}$/.test(t);
    if (!ok(start) || !ok(activity)) throw new Error('Bad token');
    const d = (await ctx.db.query('devices').withIndex('by_user', (q) => q.eq('userId', user._id)).collect()).find((x) => x.platform === 'ios');
    if (d) await ctx.db.patch(d._id, { ...(start ? { liveStartToken: start } : {}), ...(activity ? { liveActivityPushToken: activity } : {}) });
  },
});

/** What apns.ts needs to talk to the watcher's phone. */
export const watch = internalQuery({
  args: { id: v.id('liveSessions') },
  handler: async (ctx, { id }) => {
    const s = await ctx.db.get(id);
    if (!s) return null;
    const members = await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', s.coupleId)).collect();
    const to = members.find((m) => m.userId !== s.userId);
    if (!to) return null;
    const dev = (await ctx.db.query('devices').withIndex('by_user', (q) => q.eq('userId', to.userId)).collect()).find((d) => d.platform === 'ios');
    const dest = s.destinationPlaceId ? await ctx.db.get(s.destinationPlaceId) : null;
    const progress = s.startM && s.distanceM !== undefined ? Math.min(1, Math.max(0, 1 - s.distanceM / s.startM)) : 0;
    return {
      fromId: s.userId, toId: to.userId, session: s, deviceId: dev?._id ?? null, startToken: dev?.liveStartToken ?? null, activityToken: dev?.liveActivityPushToken ?? null,
      props: { distanceM: s.distanceM ?? 0, etaMin: s.etaMin ?? null, dest: dest?.name ?? '', progress },
    };
  },
});

export const dropToken = internalMutation({
  args: { deviceId: v.id('devices'), which: v.union(v.literal('start'), v.literal('activity')) },
  handler: async (ctx, { deviceId, which }): Promise<void> => {
    if (await ctx.db.get(deviceId)) await ctx.db.patch(deviceId, which === 'start' ? { liveStartToken: undefined } : { liveActivityPushToken: undefined });
  },
});

export const purge = internalMutation({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }): Promise<void> => {
    const rows = await ctx.db.query('liveSessions').withIndex('by_couple_ended', (q) => q.eq('coupleId', coupleId)).take(200);
    for (const r of rows) await ctx.db.delete(r._id);
    if (rows.length === 200) await ctx.scheduler.runAfter(0, internal.live.purge, { coupleId });
  },
});
