// Run: node scripts/library.check.ts
import assert from 'node:assert/strict';
import { LIBRARY } from '../convex/storyLibrary.ts';

assert.ok(LIBRARY.length >= 30, `only ${LIBRARY.length} stories`);
assert.equal(new Set(LIBRARY.map(([t]) => t)).size, LIBRARY.length, 'duplicate title');
for (const [title, text] of LIBRARY) {
  assert.ok(title.length <= 80, title);
  const words = text.trim().split(/\s+/).length;
  assert.ok(words >= 250 && words <= 800, `${title}: ${words} words`);
  assert.ok(!/spicy|naughty|sex|kill|blood|gun\b|death|died/i.test(text), `${title}: not bedtime-safe`);
}
console.log('library ok');
