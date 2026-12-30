// Run: node scripts/leak.check.ts
// Naughty data may only be touched by naughty.ts, pairing.ts (unpair deletes it), the schema and the home AI box queue (ai.ts,
// aiRules.ts), and only the naughty screens may call it. So it cannot reach a widget, a notification, a log, Google Calendar or the offline outbox. Period data has the same rule
// for widgets and notifications.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const ALLOWED = new Set(['naughty.ts', 'naughtySeed.ts', 'pairing.ts', 'schema.ts', 'notes.ts', 'ai.ts', 'aiRules.ts']);
const TABLES = /['"](naughtyEntries|positions|positionMarks|naughtyMapEntries)['"]|deck:\s*['"]naughty['"]|spicy|visibility\s*===\s*['"]naughty['"]/;
for (const f of readdirSync('convex').filter((f) => f.endsWith('.ts') && !ALLOWED.has(f))) {
  assert.ok(!TABLES.test(readFileSync(`convex/${f}`, 'utf8')), `${f} touches naughty data`);
}
// notes.ts may only mention naughty to refuse it
const notes = readFileSync('convex/notes.ts', 'utf8');
assert.ok(!/insert\('notes'[^)]*naughty/.test(notes), 'notes.ts must never create naughty notes');
// The app: only the screens behind the gate may name anything naughty on the server.
const files = (dir: string) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => `${dir}/${f}`);
const read = (f: string) => readFileSync(f, 'utf8');
const NAUGHTY_USE = /api\.naughty|internal\.naughty|from ['"][^'"]*\/naughty(Seed)?['"]|naughtyMapEntries|naughtyEntries/;
const app = files('src').filter((f) => !f.startsWith('src/app/naughty/'));
assert.ok(app.includes('src/lib/outbox.ts') && app.includes('src/widgets/PostWidget.tsx') && app.includes('src/tasks/refresh.ts'), 'the scan must reach outbox, widgets and tasks');
for (const f of app) assert.ok(!NAUGHTY_USE.test(read(f)), `${f} reaches naughty data`);
for (const f of files('convex').filter((f) => !f.startsWith('convex/_generated/') && !['convex/naughty.ts', 'convex/naughtySeed.ts', 'convex/schema.ts', 'convex/pairing.ts', 'convex/ai.ts'].includes(f))) {
  assert.ok(!NAUGHTY_USE.test(read(f)), `${f} reaches naughty data`);
}
assert.ok(!/naughty\.(?!purge)/.test(read('convex/pairing.ts').replace(/\/\/.*$/gm, '')), 'pairing.ts may only purge');

// naughty.ts itself: nothing leaves it. No pushes, no Google, no logging, and the only thing it schedules is its own purge.
const naughty = read('convex/naughty.ts');
assert.ok(!/console\.|fetch\(|internal\.(?!naughty\.purge)/.test(naughty), 'naughty.ts sends or logs something');
// The AI queue passes naughty cards to the home box only: it sends and logs nothing itself, and reads no naughty table.
for (const f of ['convex/ai.ts', 'convex/aiRules.ts']) assert.ok(!/console\.|fetch\(|internal\.(?!ai\.)|query\('(positions|challenges|tips|naughty)/.test(read(f)), `${f} sends, logs or reads something`);
// The map is typed in by hand: it never asks where the phone is.
const map = read('src/app/naughty/map.tsx');
assert.ok(!/expo-location|expo-maps|getCurrentPosition|LastKnownPosition|latitude|longitude/.test(map), 'the naughty map reads a location');

// Period data: never pushed, never in a widget, never on Google.
assert.ok(!/scheduler|internal\.|console\.|fetch\(/.test(read('convex/cycle.ts')), 'cycle.ts sends or logs something');
for (const f of [...files('src/widgets'), ...files('src/tasks'), 'src/lib/widget.ts', 'src/lib/postWidget.ts', 'convex/push.ts', 'convex/calendar.ts', 'convex/milestones.ts', 'convex/posts.ts']) {
  assert.ok(!/api\.cycle|cycleShares|cycleRecords|health-connect|lib\/health/.test(read(f)), `${f} touches period data`);
}
console.log('leak ok');
