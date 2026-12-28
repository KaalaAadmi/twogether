// Run: node src/lib/calendar.check.ts
import assert from 'node:assert/strict';
import { colorHex, dayOf, monthCells, shiftDate } from './calendar.ts';

assert.equal(colorHex('9'), '#3f51b5');
assert.equal(colorHex(undefined), '#A39BA0');
assert.equal(dayOf({ allDay: true, start: '2026-11-14', end: '2026-11-15' }), '2026-11-14');
const cells = monthCells(2026, 10); // Nov 2026 starts on a Sunday -> 6 blank cells
assert.equal(cells.filter((c) => c === null).length, 6);
assert.equal(cells.at(-1), '2026-11-30');
assert.equal(shiftDate('2026-10-31', 1), '2026-11-01');
assert.equal(shiftDate('2026-03-01', -1), '2026-02-28');
console.log('calendar ok');
