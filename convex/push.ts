import { v } from 'convex/values';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { internalAction, internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { haversineM, liveCard, shouldPing } from './rules';
import { memberOf, requireUser } from './users';

// Stores this phone's Expo push token on its device row.
export const setToken = mutation({
  args: { platform: v.union(v.literal('ios'), v.literal('android')), token: v.string() },
  handler: async (ctx, { platform, token }) => {
    if (!/^Expo(nent)?PushToken\[[\w-]+\]$/.test(token)) throw new Error('Bad token');
    const user = await requireUser(ctx);
    const d = (await ctx.db.query('devices').withIndex('by_user', (q) => q.eq('userId', user._id)).collect()).find((d) => d.platform === platform);
    if (d) await ctx.db.patch(d._id, { expoPushToken: token });
  },
});

/** Whether the server holds a push token for this phone (Settings shows a warning when it doesn't). */
export const registered = query({
  args: { platform: v.union(v.literal('ios'), v.literal('android')) },
  handler: async (ctx, { platform }) => {
    const user = await requireUser(ctx);
    const ds = await ctx.db.query('devices').withIndex('by_user', (q) => q.eq('userId', user._id)).take(5);
    return ds.some((d) => d.platform === platform && !!d.expoPushToken);
  },
});

export const tokensFor = internalQuery({
  args: { userId: v.id('users') },
  handler: async (ctx, { userId }) => {
    const ds = await ctx.db.query('devices').withIndex('by_user', (q) => q.eq('userId', userId)).collect();
    return ds.flatMap((d) => (d.expoPushToken ? [d.expoPushToken] : []));
  },
});

// Like tokensFor, but with the platform: the two need different payloads.
export const devicesFor = internalQuery({
  args: { userId: v.id('users') },
  handler: async (ctx, { userId }) => {
    const ds = await ctx.db.query('devices').withIndex('by_user', (q) => q.eq('userId', userId)).collect();
    return ds.flatMap((d) => (d.expoPushToken ? [{ token: d.expoPushToken, platform: d.platform }] : []));
  },
});

export const dropToken = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    for (const d of await ctx.db.query('devices').collect()) if (d.expoPushToken === token) await ctx.db.patch(d._id, { expoPushToken: undefined });
  },
});

// Title for a push about `fromId`, as seen by `toId`: their nickname for them, or the real name if they asked for it.
export async function nameFor(ctx: QueryCtx, fromId: Id<'users'>, toId: Id<'users'>): Promise<string> {
  const from = await ctx.db.get(fromId);
  const to = await memberOf(ctx, toId);
  if (!from) return 'Your partner';
  return to?.realNameInNotifications ? from.name : (to?.partnerNickname ?? from.name);
}

export const label = internalQuery({
  args: { fromId: v.id('users'), toId: v.id('users') },
  handler: (ctx, { fromId, toId }) => nameFor(ctx, fromId, toId),
});

/**
 * Android only: which phones should redraw their ongoing distance notification, with what. Throttled (rules.shouldPing);
 * records what it decided to send on the recipient's device row, so it runs inside the upload mutation.
 */
export async function planDistancePings(ctx: MutationCtx, coupleId: Id<'couples'>, now: number) {
  const rows = await ctx.db.query('latestLocations').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).take(2);
  if (rows.length !== 2) return [];
  const distanceM = haversineM(rows[0], rows[1]);
  const out: { token: string; name: string; distanceM: number; at: number }[] = [];
  for (const [me, them] of [[rows[0], rows[1]], [rows[1], rows[0]]]) {
    const devices = await ctx.db.query('devices').withIndex('by_user', (q) => q.eq('userId', me.userId)).take(5);
    for (const d of devices) {
      if (d.platform !== 'android' || !d.expoPushToken) continue;
      const places = await ctx.db.query('places').withIndex('by_user', (q) => q.eq('userId', them.userId)).take(100);
      const next = { distanceM, at: now, place: places.find((p) => haversineM(p, them) <= p.radiusM)?.name ?? null };
      if (!shouldPing(d.lastPing, next)) continue;
      await ctx.db.patch(d._id, { lastPing: next });
      out.push({ token: d.expoPushToken, name: await nameFor(ctx, them.userId, me.userId), distanceM, at: them.recordedAt });
    }
  }
  return out;
}

// Data-only push that wakes src/tasks/refresh.ts to update the ongoing "distance" notification on her Samsung.
// Normal priority: it is not time-critical, and high-priority messages with nothing new to see get an app demoted by FCM.
export const distancePing = internalAction({
  args: { targets: v.array(v.object({ token: v.string(), name: v.string(), distanceM: v.number(), at: v.number() })) },
  handler: async (_ctx, { targets }) => {
    const msgs = targets.map((t) => ({ to: t.token, data: { type: 'distance', name: t.name, distanceM: t.distanceM, at: t.at }, priority: 'normal', channelId: 'default' }));
    const res = await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(msgs) });
    if (!res.ok) throw new Error(`Expo push ${res.status}`);
  },
});

const POSTED = { photo: 'sent you a photo', note: 'left you a note', doodle: 'sent you a doodle' };
// A new widget post: one visible, generic notification that also wakes the app to redraw the widget (never the content itself).
export const postPing = internalAction({
  args: { fromId: v.id('users'), toId: v.id('users'), what: v.union(v.literal('photo'), v.literal('note'), v.literal('doodle')) },
  handler: async (ctx, { fromId, toId, what }) => {
    const wants = await ctx.runQuery(internal.push.wants, { userId: toId, pref: 'posts' });
    const [name, devices] = await Promise.all([ctx.runQuery(internal.push.label, { fromId, toId }), ctx.runQuery(internal.push.devicesFor, { userId: toId })]);
    const data = { type: 'post' }, title = `${name} ${POSTED[what]}`;
    const msgs = devices.flatMap((d) => [
      ...(wants ? [{ to: d.token, title, data, sound: 'default', channelId: 'default', priority: 'high', ...(d.platform === 'ios' && { contentAvailable: true }) }] : []),
      // Android only runs the background task for a data-only message.
      ...(d.platform === 'android' ? [{ to: d.token, data, priority: 'high', channelId: 'default' }] : []),
    ]);
    if (!msgs.length) return;
    const res = await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(msgs) });
    if (!res.ok) throw new Error(`Expo push ${res.status}`);
  },
});

// Android: the partner's "on my way" as a Live Update / Now Bar notification (src/lib/liveUpdate.ts). Data-only, so it also works with the app closed.
export const livePing = internalAction({
  args: { id: v.id('liveSessions') },
  handler: async (ctx, { id }): Promise<void> => {
    const w = await ctx.runQuery(internal.live.watch, { id });
    if (!w || w.session.mode !== 'onMyWay' || !(await ctx.runQuery(internal.push.wants, { userId: w.toId, pref: 'onway' }))) return;
    const devices = (await ctx.runQuery(internal.push.devicesFor, { userId: w.toId })).filter((d) => d.platform === 'android');
    if (!devices.length) return;
    const done = !!w.session.endedAt && w.session.etaMin === 0;
    const data = w.session.endedAt && !done
      ? { type: 'live', end: true }
      : { type: 'live', ...liveCard({ name: await ctx.runQuery(internal.push.label, { fromId: w.fromId, toId: w.toId }), dest: w.props.dest, distanceM: w.props.distanceM, etaMin: w.props.etaMin, done, progress: w.props.progress }) };
    const res = await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(devices.map((d) => ({ to: d.token, data, priority: 'high', channelId: 'default' }))) });
    if (!res.ok) throw new Error(`Expo push ${res.status}`);
  },
});

export const placeAlert = internalAction({
  args: { fromId: v.id('users'), toId: v.id('users'), place: v.string(), isHome: v.boolean(), kind: v.union(v.literal('enter'), v.literal('exit')) },
  handler: async (ctx, { fromId, toId, place, isHome, kind }) => {
    const name = await ctx.runQuery(internal.push.label, { fromId, toId });
    const where = isHome ? 'home' : place;
    const title = kind === 'enter' ? (isHome ? `${name} got home` : `${name} arrived at ${where}`) : `${name} left ${where}`;
    await ctx.runAction(internal.push.send, { toId, title, channelId: 'default', pref: 'place' });
  },
});

// "Where are you?" Both phones answer without being touched (src/tasks/refresh.ts). Android: high-priority data push.
// iOS: a background push (content-available, no alert), which Apple requires to be sent at normal priority (APNs 5).
export const refreshPing = internalAction({
  args: { fromId: v.id('users'), toId: v.id('users') },
  handler: async (ctx, { fromId, toId }) => {
    const [name, devices] = await Promise.all([ctx.runQuery(internal.push.label, { fromId, toId }), ctx.runQuery(internal.push.devicesFor, { userId: toId })]);
    if (!devices.length) return;
    const msgs = devices.map((d) =>
      d.platform === 'android'
        ? { to: d.token, data: { type: 'refresh', name }, priority: 'high', channelId: 'default' }
        : { to: d.token, data: { type: 'refresh' }, contentAvailable: true, priority: 'normal' },
    );
    const res = await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(msgs) });
    if (!res.ok) throw new Error(`Expo push ${res.status}`);
    const { data } = (await res.json()) as { data: { details?: { error?: string } }[] };
    for (const [i, t] of data.entries()) if (t.details?.error === 'DeviceNotRegistered') await ctx.runMutation(internal.push.dropToken, { token: devices[i].token });
  },
});

// Per-type switches from Settings › Notifications. Everything is on unless the member turned it off; these start off.
const OFF_BY_DEFAULT = ['countdowns', 'sharePrompt'];
export async function wantsPref(ctx: QueryCtx, userId: Id<'users'>, pref: string) {
  const m = await memberOf(ctx, userId);
  return m?.notificationPrefs[pref] ?? !OFF_BY_DEFAULT.includes(pref);
}
export const wants = internalQuery({
  args: { userId: v.id('users'), pref: v.string() },
  handler: (ctx, { userId, pref }) => wantsPref(ctx, userId, pref),
});

export const send = internalAction({
  args: { toId: v.id('users'), title: v.string(), body: v.optional(v.string()), channelId: v.string(), pref: v.optional(v.string()), data: v.optional(v.record(v.string(), v.string())) },
  handler: async (ctx, { toId, title, body, channelId, pref, data: extra }) => {
    if (pref && !(await ctx.runQuery(internal.push.wants, { userId: toId, pref }))) return;
    const tokens = await ctx.runQuery(internal.push.tokensFor, { userId: toId });
    if (!tokens.length) return;
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(tokens.map((to) => ({ to, title, body, data: extra, channelId, sound: 'default', priority: 'high' }))),
    });
    if (!res.ok) throw new Error(`Expo push ${res.status}`);
    const { data } = (await res.json()) as { data: { status: string; details?: { error?: string } }[] };
    for (const [i, t] of data.entries()) {
      if (t.details?.error === 'DeviceNotRegistered') await ctx.runMutation(internal.push.dropToken, { token: tokens[i] });
    }
  },
});
