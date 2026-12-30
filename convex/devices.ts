import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalMutation, internalQuery, mutation } from './_generated/server';
import { arriveAt, trackLive } from './live';
import { planDistancePings } from './push';
import { answerRequests } from './refresh';
import { dublinDate, haversineM, newUploadKey, sha256Hex, stillAfter, TRIGGERS, type Point } from './rules';
import { memberOf, requireUser } from './users';

// Issues this phone's upload key. The raw key is returned once; only its hash is stored.
// Registering again (reinstall, new phone) replaces the old key for that platform.
export const register = mutation({
  args: { platform: v.union(v.literal('ios'), v.literal('android')), expoPushToken: v.optional(v.string()) },
  handler: async (ctx, { platform, expoPushToken }) => {
    const user = await requireUser(ctx);
    const key = newUploadKey();
    const uploadKeyHash = await sha256Hex(key);
    const now = Date.now();
    const old = await ctx.db.query('devices').withIndex('by_user', (q) => q.eq('userId', user._id)).collect();
    for (const d of old.filter((d) => d.platform === platform)) await ctx.db.delete(d._id);
    await ctx.db.insert('devices', { userId: user._id, platform, expoPushToken, uploadKeyHash, lastSeenAt: now });
    return key;
  },
});

// Called by the HTTP endpoint after it has hashed the key. Returns false if the key is unknown.
export const ingest = internalMutation({
  args: {
    uploadKeyHash: v.string(),
    points: v.array(v.object({
      lat: v.number(), lng: v.number(), accuracyM: v.number(), recordedAt: v.number(),
      battery: v.optional(v.number()), charging: v.optional(v.boolean()),
      trigger: v.optional(v.union(...TRIGGERS.map((t) => v.literal(t)))),
      arrivedAt: v.optional(v.number()), departedAt: v.optional(v.number()),
    })),
  },
  handler: async (ctx, { uploadKeyHash, points }) => {
    const device = await ctx.db.query('devices').withIndex('by_upload_key', (q) => q.eq('uploadKeyHash', uploadKeyHash)).unique();
    if (!device) return false;
    const member = await memberOf(ctx, device.userId);
    if (!member) return false; // unpaired or unpaired-since: nothing to share
    const now = Date.now();
    await ctx.db.patch(device._id, { lastSeenAt: now });
    if (points.length === 0) return true;

    for (const p of points) {
      await ctx.db.insert('locationPoints', { userId: device.userId, lat: p.lat, lng: p.lng, accuracyM: p.accuracyM, recordedAt: p.recordedAt });
    }
    // Before the early return below: the answer can be a cached fix that is no newer than what is already stored.
    await answerRequests(ctx, device.userId, points, now);
    const latest = points.reduce((a: Point, b: Point) => (b.recordedAt > a.recordedAt ? b : a));
    const row = await ctx.db.query('latestLocations').withIndex('by_user', (q) => q.eq('userId', device.userId)).unique();
    if (row && row.recordedAt >= latest.recordedAt) return true; // a late batch must not move the pin backwards
    if (row) {
      const date = dublinDate(latest.recordedAt);
      const gap = latest.recordedAt - row.recordedAt;
      const g = await ctx.db.query('reportGaps').withIndex('by_user_date', (q) => q.eq('userId', device.userId).eq('date', date)).unique();
      if (!g) await ctx.db.insert('reportGaps', { userId: device.userId, date, maxGapMs: gap });
      else if (gap > g.maxGapMs) await ctx.db.patch(g._id, { maxGapMs: gap });
    }
    const newer = points.filter((p) => !row || p.recordedAt > row.recordedAt).sort((a, b) => a.recordedAt - b.recordedAt);
    const still = stillAfter(row ? { lat: row.stillLat ?? row.lat, lng: row.stillLng ?? row.lng, since: row.stillSince ?? row.recordedAt } : undefined, newer)!;
    const doc = {
      userId: device.userId, coupleId: member.coupleId, lat: latest.lat, lng: latest.lng, accuracyM: latest.accuracyM,
      battery: latest.battery, charging: latest.charging, recordedAt: latest.recordedAt, receivedAt: now,
      stillSince: still.since, stillLat: still.lat, stillLng: still.lng,
    };
    if (row) await ctx.db.replace(row._id, doc);
    else await ctx.db.insert('latestLocations', doc);
    await trackLive(ctx, device.userId, member.coupleId, row ?? undefined, latest);
    const targets = await planDistancePings(ctx, member.coupleId, now);
    if (targets.length) await ctx.scheduler.runAfter(0, internal.push.distancePing, { targets });
    return true;
  },
});

// Geofence enter/exit from the background task. Pushes the partner "{name} got home" / "left home" / "arrived at X".
export const placeEvent = internalMutation({
  args: { uploadKeyHash: v.string(), placeId: v.string(), kind: v.union(v.literal('enter'), v.literal('exit')), at: v.number() },
  handler: async (ctx, { uploadKeyHash, placeId, kind, at }) => {
    const device = await ctx.db.query('devices').withIndex('by_upload_key', (q) => q.eq('uploadKeyHash', uploadKeyHash)).unique();
    if (!device) return false;
    const member = await memberOf(ctx, device.userId);
    const id = ctx.db.normalizeId('places', placeId);
    const place = id && (await ctx.db.get(id));
    if (!member || !place || place.userId !== device.userId) return true; // stale region (place deleted): nothing to do, don't retry
    const now = Date.now();
    const last = await ctx.db.query('placeEvents').withIndex('by_user_time', (q) => q.eq('userId', device.userId)).order('desc').take(20);
    // OS can fire the same transition twice; the first one already told her.
    if (last.find((e) => e.placeId === place._id)?.kind === kind) return true;
    await ctx.db.insert('placeEvents', { userId: device.userId, placeId: place._id, kind, at: Math.min(at, now) });
    if (kind === 'enter') await arriveAt(ctx, device.userId, member.coupleId, place._id);
    const others = await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', member.coupleId)).collect();
    const to = others.find((m) => m.userId !== device.userId);
    if (to) await ctx.scheduler.runAfter(0, internal.push.placeAlert, { fromId: device.userId, toId: to.userId, place: place.name, isHome: place.isHome, kind });
    return true;
  },
});

// Deletes raw points older than 48 h (PRD). Scheduled in crons.ts; a full batch schedules the next one.
export const pruneOldPoints = internalMutation({
  args: {},
  handler: async (ctx): Promise<number> => {
    const cutoff = Date.now() - 48 * 60 * 60_000;
    const old = await ctx.db.query('locationPoints').withIndex('by_time', (q) => q.lt('recordedAt', cutoff)).take(500);
    for (const p of old) await ctx.db.delete(p._id);
    if (old.length === 500) await ctx.scheduler.runAfter(0, internal.devices.pruneOldPoints);
    return old.length;
  },
});

// What the iOS lock-screen widget shows, handed back to the phone that just uploaded. Same data the Map tab already shows:
// the partner's distance, how old their fix is, and the saved place of theirs they are in.
export const glance = internalQuery({
  args: { uploadKeyHash: v.string() },
  handler: async (ctx, { uploadKeyHash }) => {
    const device = await ctx.db.query('devices').withIndex('by_upload_key', (q) => q.eq('uploadKeyHash', uploadKeyHash)).unique();
    const member = device && (await memberOf(ctx, device.userId));
    if (!device || !member) return null;
    const rows = await ctx.db.query('latestLocations').withIndex('by_couple', (q) => q.eq('coupleId', member.coupleId)).collect();
    const mine = rows.find((r) => r.userId === device.userId), theirs = rows.find((r) => r.userId !== device.userId);
    if (!mine || !theirs) return null;
    const from = await ctx.db.get(theirs.userId);
    const places = await ctx.db.query('places').withIndex('by_user', (q) => q.eq('userId', theirs.userId)).collect();
    return {
      name: member.realNameInNotifications ? (from?.name ?? 'Your partner') : (member.partnerNickname ?? from?.name ?? 'Your partner'),
      distanceM: haversineM(mine, theirs), at: theirs.recordedAt,
      place: places.find((p) => haversineM(p, theirs) <= p.radiusM)?.name ?? null,
    };
  },
});
