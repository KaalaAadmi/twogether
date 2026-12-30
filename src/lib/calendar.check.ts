// Run: node src/lib/calendar.check.ts
import assert from 'node:assert/strict';
import { colorHex, dayOf, monthCells, shiftDate, colorName, ownColor } from './calendar.ts';

assert.equal(colorHex('9'), '#3f51b5');
assert.equal(colorHex(undefined), '#A39BA0');
assert.equal(dayOf({ allDay: true, start: '2026-11-14', end: '2026-11-15' }), '2026-11-14');
const cells = monthCells(2026, 10); // Nov 2026 starts on a Sunday -> 6 blank cells
assert.equal(cells.filter((c) => c === null).length, 6);
assert.equal(cells.at(-1), '2026-11-30');
assert.equal(shiftDate('2026-10-31', 1), '2026-11-01');
assert.equal(shiftDate('2026-03-01', -1), '2026-02-28');
// Events without a colour take the calendar's own, under Google's name for it.
assert.deepEqual(ownColor('#9fe1e7'), { hex: '#039be5', name: 'Peacock' });
assert.equal(ownColor('#D81B60').name, 'Cherry Blossom');
assert.deepEqual(ownColor('#123456'), { hex: '#123456', name: 'Calendar colour' });
assert.equal(colorHex('11', '#9fe1e7'), '#d50000');
assert.equal(colorName(null, '#f83a22'), 'Tomato');
console.log('calendar ok');
