// Run: node scripts/location.check.ts
import assert from 'node:assert/strict';
import { isCrossing, parsePoints, refreshAllowed, shouldPing, stillAfter } from '../convex/rules.ts';

const min = 60_000;
const now = 1_700_000_000_000;

// distance ping throttle
const last = { distanceM: 3000, at: now, place: null };
assert.ok(shouldPing(undefined, last), 'first one always goes');
assert.ok(!shouldPing(last, { ...last, distanceM: 3099, at: now + 14 * min }), 'nothing new');
assert.ok(shouldPing(last, { ...last, distanceM: 2900 }), '100 m closer');
assert.ok(shouldPing(last, { ...last, at: now + 15 * min }), '15 min of silence');
assert.ok(shouldPing(last, { ...last, place: 'Home' }), 'place name changed');

// refresh rate limit: 30 s gap and 20 an hour
assert.equal(refreshAllowed([], now), 'ok');
assert.equal(refreshAllowed([now - 29_000], now), 'gap');
assert.equal(refreshAllowed([now - 30_000], now), 'ok');
const every2 = Array.from({ length: 20 }, (_, i) => now - (i + 1) * 2 * min);
assert.equal(refreshAllowed(every2, now), 'cap');
assert.equal(refreshAllowed(every2.slice(1), now), 'ok');
assert.equal(refreshAllowed(every2.map((t) => t - 60 * min), now), 'ok', 'old ones fall out of the hour');

// stillSince: 0.0001 deg latitude is about 11 m
const at = (lat: number, m: number) => ({ lat: 53 + lat, lng: -6, recordedAt: now + m * min });
const still = stillAfter(undefined, [at(0, 0), at(0.0005, 15), at(0.0002, 30)]);
assert.equal(still?.since, now, 'jitter within 100 m keeps the start time');
assert.equal(stillAfter(still, [at(0.002, 45)])?.since, now + 45 * min, 'moved away');
const walk = Array.from({ length: 30 }, (_, i) => at(i * 0.0002, i)); // 22 m steps: every step is small, the walk is not
assert.ok(stillAfter(undefined, walk)!.since >= now + 25 * min, 'a slow walk does not count as staying');
assert.equal(stillAfter(still, []), still);

// trigger: known values kept, anything else dropped without losing the point
const p = { lat: 1, lng: 1, accuracyM: 5, recordedAt: now };
const parsed = parsePoints({ points: [{ ...p, trigger: 'refresh' }, { ...p, trigger: 'bogus' }, p] }, now)!;
assert.deepEqual(parsed.map((x) => x.trigger), ['refresh', undefined, undefined]);

// geofence states reported on registration are not arrivals
assert.ok(!isCrossing(null, 'exit'), 'first report of a place');
assert.ok(!isCrossing('exit', 'exit'), 'repeat');
assert.ok(isCrossing('exit', 'enter'));
assert.ok(isCrossing('enter', 'exit'));
console.log('location ok');
