// Run: node src/lib/freshness.check.ts
import assert from 'node:assert/strict';
import { ageLabel, distanceLabel, freshness, zoomFor } from './freshness.ts';

const min = 60_000;
assert.equal(freshness(14 * min), 'fresh');
assert.equal(freshness(15 * min), 'recent');
assert.equal(freshness(60 * min), 'stale');
assert.equal(ageLabel(0), 'Updated just now');
assert.equal(ageLabel(2 * min), 'Updated 2 min ago');
assert.equal(ageLabel(3 * 60 * min), 'Last seen 3 h ago');
assert.equal(distanceLabel(84), '80 m');
assert.equal(distanceLabel(3200), '3.2 km');
assert.equal(distanceLabel(42_000), '42 km');
assert.equal(zoomFor(3200, 53), 12); // across town
assert.equal(zoomFor(10, 53), 17); // clamped near
assert.equal(zoomFor(9_000_000, 0), 3); // clamped far
console.log('freshness ok');
