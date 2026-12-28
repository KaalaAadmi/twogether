// Run: node src/lib/glance.check.ts
import assert from 'node:assert/strict';
import { shortAge, timeline } from './glance.ts';

assert.equal(shortAge(20_000), 'just now');
assert.equal(shortAge(6 * 60_000), '6 min ago');
assert.equal(shortAge(61 * 60_000), '1 h ago');
assert.equal(shortAge(30 * 3_600_000), 'over a day ago');

const now = 1_000_000_000_000;
const t = timeline({ name: 'Bella', distance: '3.2 km', at: now - 6 * 60_000, place: null }, now);
assert.equal(t.length, 24);
assert.equal(t[0].props.age, '6 min ago');
assert.equal(t[1].props.age, '11 min ago', 'each entry shows its own age');
assert.equal(t[0].props.distance, '3.2 km');
assert.ok(!('place' in t[0].props));
console.log('widget ok');
