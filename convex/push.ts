import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalAction, internalMutation, internalQuery, mutation } from './_generated/server';
import { haversineM, liveCard } from './rules';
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

export const tokensFor = internalQuery({
  args: { userId: v.id('users') },
  handler: async (ctx, { userId }) => {
    const ds = await ctx.db.query('devices').withIndex('by_user', (q) => q.eq('userId', userId)).collect();
    return ds.flatMap((d) => (d.expoPushToken ? [d.expoPushToken] : []));
  },
});

// Like tokensFor, but with the platform: Android gets a silent data push, iOS a visible one.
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
export const label = internalQuery({
  args: { fromId: v.id('users'), toId: v.id('users') },
  handler: async (ctx, { fromId, toId }) => {
    const from = await ctx.db.get(fromId);
    const to = await memberOf(ctx, toId);
    if (!from) return 'Your partner';
    return to?.realNameInNotifications ? from.name : (to?.partnerNickname ?? from.name);
  },
});

// Android only: each Android phone in the couple with the distance to the other and when the other's fix was taken.
export const distanceFor = internalQuery({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }) => {
    const rows = await ctx.db.query('latestLocations').withIndex('by_couple', (q) => q.eq('coupleId', coupleId)).collect();
    if (rows.length !== 2) return [];
    const distanceM = haversineM(rows[0], rows[1]);
    const out: { token: string; name: string; distanceM: number; at: number }[] = [];
    for (const [me, them] of [[rows[0], rows[1]], [rows[1], rows[0]]]) {
      const name = await ctx.runQuery(internal.push.label, { fromId: them.userId, toId: me.userId });
      const ds = await ctx.db.query('devices').withIndex('by_user', (q) => q.eq('userId', me.userId)).collect();
      for (const d of ds) if (d.platform === 'android' && d.expoPushToken) out.push({ token: d.expoPushToken, name, distanceM, at: them.recordedAt });
    }
    return out;
  },
});

// Data-only push that wakes src/tasks/refresh.ts to update the ongoing "distance" notification on her Samsung.
// ponytail: one push per accepted upload (about every 3 min); throttle if Expo push limits ever bite.
export const distancePing = internalAction({
  args: { coupleId: v.id('couples') },
  handler: async (ctx, { coupleId }) => {
    const targets = await ctx.runQuery(internal.push.distanceFor, { coupleId });
    if (!targets.length) return;
    const msgs = targets.map((t) => ({ to: t.token, data: { type: 'distance', name: t.name, distanceM: t.distanceM, at: t.at }, priority: 'high', channelId: 'default' }));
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

// "Where are you?" Android: a data-only high-priority push wakes a headless task (src/tasks/refresh.ts) that uploads a fix.
// iOS throttles silent pushes, so it gets a visible one; tapping it opens the app, which uploads the fix.
export const refreshPing = internalAction({
  args: { fromId: v.id('users'), toId: v.id('users') },
  handler: async (ctx, { fromId, toId }) => {
    const [name, devices] = await Promise.all([ctx.runQuery(internal.push.label, { fromId, toId }), ctx.runQuery(internal.push.devicesFor, { userId: toId })]);
    if (!devices.length) return;
    const msgs = devices.map((d) =>
      d.platform === 'android'
        ? { to: d.token, data: { type: 'refresh' }, priority: 'high', channelId: 'default' }
        : { to: d.token, title: `${name} would like to see where you are`, body: 'Tap to share your location', data: { type: 'refresh' }, sound: 'default', priority: 'high', channelId: 'default' },
    );
    const res = await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(msgs) });
    if (!res.ok) throw new Error(`Expo push ${res.status}`);
    const { data } = (await res.json()) as { data: { details?: { error?: string } }[] };
    for (const [i, t] of data.entries()) if (t.details?.error === 'DeviceNotRegistered') await ctx.runMutation(internal.push.dropToken, { token: devices[i].token });
  },
});

// Per-type switches from Settings › Notifications. Everything is on unless the member turned it off; countdowns start off.
const OFF_BY_DEFAULT = ['countdowns'];
export const wants = internalQuery({
  args: { userId: v.id('users'), pref: v.string() },
  handler: async (ctx, { userId, pref }) => {
    const m = await memberOf(ctx, userId);
    return m?.notificationPrefs[pref] ?? !OFF_BY_DEFAULT.includes(pref);
  },
});

export const send = internalAction({
  args: { toId: v.id('users'), title: v.string(), body: v.optional(v.string()), channelId: v.string(), pref: v.optional(v.string()) },
  handler: async (ctx, { toId, title, body, channelId, pref }) => {
    if (pref && !(await ctx.runQuery(internal.push.wants, { userId: toId, pref }))) return;
    const tokens = await ctx.runQuery(internal.push.tokensFor, { userId: toId });
    if (!tokens.length) return;
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(tokens.map((to) => ({ to, title, body, channelId, sound: 'default', priority: 'high' }))),
    });
    if (!res.ok) throw new Error(`Expo push ${res.status}`);
    const { data } = (await res.json()) as { data: { status: string; details?: { error?: string } }[] };
    for (const [i, t] of data.entries()) {
      if (t.details?.error === 'DeviceNotRegistered') await ctx.runMutation(internal.push.dropToken, { token: tokens[i] });
    }
  },
});
