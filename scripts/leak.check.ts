// Run: node scripts/leak.check.ts
// Naughty data may only be touched by naughty.ts, pairing.ts (unpair deletes it) and the schema.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const ALLOWED = new Set(['naughty.ts', 'naughtySeed.ts', 'pairing.ts', 'schema.ts', 'notes.ts']);
const TABLES = /['"](naughtyEntries|positions|positionMarks|naughtyMapEntries)['"]|deck:\s*['"]naughty['"]|spicy|visibility\s*===\s*['"]naughty['"]/;
for (const f of readdirSync('convex').filter((f) => f.endsWith('.ts') && !ALLOWED.has(f))) {
  assert.ok(!TABLES.test(readFileSync(`convex/${f}`, 'utf8')), `${f} touches naughty data`);
}
// notes.ts may only mention naughty to refuse it
const notes = readFileSync('convex/notes.ts', 'utf8');
assert.ok(!/insert\('notes'[^)]*naughty/.test(notes), 'notes.ts must never create naughty notes');
console.log('leak ok');
