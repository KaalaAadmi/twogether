// Run: node src/lib/freshness.check.ts
import assert from 'node:assert/strict';
import { ageLabel, ago, distanceLabel, freshness, stayLabel, zoomFor } from './freshness.ts';

const min = 60_000;
assert.equal(freshness(19 * min), 'fresh', 'a 15 min heartbeat running a little late is still green');
assert.equal(freshness(20 * min), 'recent');
assert.equal(freshness(60 * min), 'stale');
assert.equal(ageLabel(0), 'Updated just now');
assert.equal(ageLabel(35 * min), 'Last checked 35 min ago');
assert.equal(ageLabel(3 * 60 * min), 'Last checked 3 h ago');
assert.equal(ago(2 * min), '2 min ago');
assert.equal(distanceLabel(84), '80 m');
assert.equal(distanceLabel(3200), '3.2 km');
assert.equal(distanceLabel(42_000), '42 km');
assert.equal(zoomFor(3200, 53), 12); // across town
assert.equal(zoomFor(10, 53), 17); // clamped near
assert.equal(zoomFor(9_000_000, 0), 3); // clamped far
const noon = new Date(2025, 5, 10, 12, 0).getTime();
assert.equal(stayLabel('Home', noon - 3 * 60 * min, noon), 'At Home since 09:00');
assert.equal(stayLabel(null, noon - 20 * min, noon), 'Same spot since 11:40');
assert.equal(stayLabel('Home', noon - 5 * min, noon), 'At Home');
assert.equal(stayLabel(null, null, noon), null);
assert.match(stayLabel(null, noon - 20 * 60 * min, noon)!, /since Mon 16:00$/);
console.log('freshness ok');
