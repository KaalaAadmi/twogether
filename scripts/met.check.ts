// Run: node scripts/met.check.ts
import assert from 'node:assert/strict';
import { addDays, bestStreak, dublinDate, isTogether, metCounts, shouldMerge } from '../convex/rules.ts';

const min = 60_000;
const now = Date.UTC(2025, 5, 10, 12, 0);
const fix = (lat: number, lng: number, age = 0, accuracyM = 10) => ({ lat, lng, accuracyM, recordedAt: now - age });
const A = fix(53.3498, -6.2603);

// together: close, far, accuracy slack, stale
assert.ok(isTogether(A, fix(53.3499, -6.2603), [], [], now));
assert.ok(!isTogether(A, fix(53.36, -6.2603), [], [], now), '1 km apart');
assert.ok(isTogether(A, fix(53.3498 + 0.0017, -6.2603, 0, 90), [], [], now), '190 m apart but accuracy adds reach');
assert.ok(isTogether(A, fix(53.3499, -6.2603, 2 * 60 * min), [], [], now), 'quiet but still current');
assert.ok(!isTogether(A, fix(53.3499, -6.2603, 4 * 60 * min), [], [], now), 'stale past cap');

// two separate Homes 100 m apart: both inside their own -> not together; same address -> together
const homeA = { lat: 53.3498, lng: -6.2603, radiusM: 150, isHome: true };
const homeB = { lat: 53.3498 + 0.0009, lng: -6.2603, radiusM: 150, isHome: true }; // ~100 m
const B = fix(homeB.lat, homeB.lng);
assert.ok(!isTogether(A, B, [homeA], [homeB], now), 'neighbours in own homes');
assert.ok(isTogether(A, fix(53.3498, -6.2603), [homeA], [homeA], now), 'shared home');
assert.ok(isTogether(A, B, [homeA], [], now), 'at her home counts');

// merge window
assert.ok(shouldMerge(now - 59 * min, now));
assert.ok(!shouldMerge(now - 60 * min, now));

// Dublin dates (summer = UTC+1, winter = UTC+0)
assert.equal(dublinDate(Date.UTC(2025, 5, 10, 23, 30)), '2025-06-11');
assert.equal(dublinDate(Date.UTC(2025, 0, 10, 23, 30)), '2025-01-10');
assert.equal(addDays('2025-03-31', 1), '2025-04-01');
assert.equal(addDays('2025-01-01', -1), '2024-12-31');

// sessions: <20 min dropped; 19+19 across Dublin midnight does not count; 25 min counts once
const at = (h: number, m = 0) => Date.UTC(2025, 5, 10, h, m);
assert.equal(metCounts([{ startAt: at(12), endAt: at(12, 19) }]).size, 0);
assert.deepEqual([...metCounts([{ startAt: at(12), endAt: at(12, 25) }])], [['2025-06-10', 1]]);
// 22:40-23:20 UTC = 23:40-00:20 Dublin: 20 min each side -> counts for both days
assert.deepEqual([...metCounts([{ startAt: at(22, 40), endAt: at(23, 20) }])].sort(), [['2025-06-10', 1], ['2025-06-11', 1]]);
// 22:45-23:25 UTC: only 15 min on the 10th, 25 on the 11th
assert.deepEqual([...metCounts([{ startAt: at(22, 45), endAt: at(23, 25) }])], [['2025-06-11', 1]]);

// The 15 min cadence: a 16 min old Android point and a sparse iOS one are both current, so a visit survives quiet spells.
assert.ok(isTogether(fix(53.3498, -6.2603, 16 * min), fix(53.3499, -6.2603, 100 * min), [], [], now), 'heartbeat + quiet iPhone');
assert.ok(isTogether(fix(53.3498, -6.2603, 15 * min), fix(53.3499, -6.2603, 179 * min), [], [], now), 'just inside the cap');
assert.ok(!isTogether(fix(53.3498, -6.2603, 15 * min), fix(53.3499, -6.2603, 181 * min), [], [], now), 'iPhone silent past the cap');
assert.ok(!isTogether(fix(53.36, -6.2603), fix(53.3499, -6.2603, 100 * min), [], [], now), 'one moved away: the newer point ends it');
// iOS visit arrival, then silence: still there up to the cap; a later departure fix elsewhere ends it.
const arrived = fix(53.3498, -6.2603, 170 * min, 65), partnerNow = fix(53.3499, -6.2603, 5 * min);
assert.ok(isTogether(arrived, partnerNow, [], [], now), 'arrived, then quiet');
assert.ok(!isTogether(fix(53.3498, -6.2603, 181 * min, 65), partnerNow, [], [], now), 'quiet past the cap');
assert.ok(!isTogether(fix(53.36, -6.2603, 2 * min), partnerNow, [], [], now), 'departed');
console.log('met ok');
