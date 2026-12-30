import { query } from './_generated/server';
import { addDays, dublinDate, haversineM } from './rules';
import { memberOf, requireUser } from './users';

// Both people's latest points for my couple, plus the distance between them.
export const pair = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) return null;
    const rows = await ctx.db.query('latestLocations').withIndex('by_couple', (q) => q.eq('coupleId', member.coupleId)).collect();
    const mine = rows.find((r) => r.userId === user._id) ?? null;
    const theirs = rows.find((r) => r.userId !== user._id) ?? null;
    const places = theirs ? await ctx.db.query('places').withIndex('by_user', (q) => q.eq('userId', theirs.userId)).collect() : [];
    // Name of the saved place they are inside, if any (their own places only, per PRD).
    const partner = (await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', member.coupleId)).take(2)).find((m) => m.userId !== user._id);
    const at = theirs ? places.find((p) => haversineM(p, theirs) <= p.radiusM) : undefined;
    const other = theirs && (await ctx.db.query('devices').withIndex('by_user', (q) => q.eq('userId', theirs.userId)).first());
    return {
      platform: other?.platform ?? null,
      partner: theirs && { lat: theirs.lat, lng: theirs.lng, battery: theirs.battery, charging: theirs.charging, recordedAt: theirs.recordedAt, placeName: at?.name ?? null, stillSince: theirs.stillSince ?? null },
      me: mine && { lat: mine.lat, lng: mine.lng, recordedAt: mine.recordedAt },
      distanceM: mine && theirs ? haversineM(mine, theirs) : null,
      nickname: member.partnerNickname ?? null,
      // Outside `partner`: a mood doesn't depend on a location having arrived.
      mood: (partner && (await ctx.db.get(partner.userId))?.mood) ?? null,
    };
  },
});

// Partner detail: the last three updates, and today's arrivals and departures (names only).
export const partnerDetail = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) return null;
    const other = (await ctx.db.query('coupleMembers').withIndex('by_couple', (q) => q.eq('coupleId', member.coupleId)).collect()).find((m) => m.userId !== user._id);
    if (!other) return null;
    const pts = await ctx.db.query('locationPoints').withIndex('by_user_time', (q) => q.eq('userId', other.userId)).order('desc').take(3);
    const events = await ctx.db.query('placeEvents').withIndex('by_user_time', (q) => q.eq('userId', other.userId)).order('desc').take(30);
    const today = dublinDate(Date.now());
    const names = new Map<string, string>();
    for (const e of events) if (!names.has(e.placeId)) names.set(e.placeId, (await ctx.db.get(e.placeId))?.name ?? 'a place');
    const list = events.map((e) => ({ at: e.at, kind: e.kind, name: names.get(e.placeId)! }));
    return {
      recent: pts.map((p) => p.recordedAt),
      today: list.filter((e) => dublinDate(e.at) === today).reverse(),
    };
  },
});

// My phone's longest silence per day for the last 7 days, oldest first (0 = no data / no gap).
export const myGaps = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const today = dublinDate(Date.now());
    const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
    const rows = await ctx.db.query('reportGaps').withIndex('by_user_date', (q) => q.eq('userId', user._id).gte('date', days[0])).take(14);
    return days.map((d) => rows.find((r) => r.date === d)?.maxGapMs ?? 0);
  },
});
