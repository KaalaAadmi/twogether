// Run: node scripts/once.check.ts — a replayed offline mutation must apply once.
import assert from 'node:assert/strict';

const seen = new Set<string>();
const firstTime = (id?: string) => (id === undefined ? true : seen.has(id) ? false : (seen.add(id), true));

let items = 0;
const addBlock = (clientId?: string) => { if (firstTime(clientId)) items++; };
addBlock('a'); addBlock('a'); // the same journal entry replayed after a force-quit
addBlock('b');
assert.equal(items, 2);
addBlock(); addBlock(); // no id (online call from older code) always applies
assert.equal(items, 4);
console.log('once ok');
