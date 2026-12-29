// Run: node scripts/rules.check.ts
import assert from 'node:assert/strict';
import { cleanNickname, haversineM, isRedeemable, newCode, normalizeCode, parsePoints, sha256Hex, splitLines, splitLink, validDate, cleanGoal, goalProgress, cleanEvent, rowFromGoogle, cleanMilestone, nextOccurrence, daysBetween, allDayBody, heatGrid, pinkShade, isNewPlace, cleanMemory, thumbKey, liveEndsAt, etaMin, arrived, LIVE_CAP_MS, liveCard, audioKeyOk, cleanStory, readSeconds, storyPrompt, parseStory, MAX_RECORD_S, mmss, countdownText, cleanPost, periodsFrom, cleanPeriods, predictPeriod } from '../convex/rules.ts';

// notes
assert.deepEqual(splitLines(' milk \n\n  eggs\nabcdef', 3), ['mil', 'egg', 'abc']);

// wishlist links
assert.deepEqual(splitLink('Linen shirt https://cos.com/x?a=1'), { text: 'Linen shirt', url: 'https://cos.com/x?a=1' });
assert.deepEqual(splitLink('https://cos.com/x'), { text: 'cos.com', url: 'https://cos.com/x' });
assert.deepEqual(splitLink('javascript:alert(1) mug'), { text: 'javascript:alert(1) mug' });
assert.deepEqual(splitLink(' plain '), { text: 'plain' });
assert.ok(validDate('2027-02-28') && !validDate('2027-02-30') && !validDate('2027-2-3') && !validDate('soon'));

// goals
assert.equal(cleanGoal({ goalType: 'amount', title: 'Japan', target: 0 }), 'Enter a target amount above 0');
assert.deepEqual(cleanGoal({ goalType: 'amount', title: ' Japan ', target: 4000, unit: '€€€€' }), { title: 'Japan', target: 4000, unit: '€€€' });
assert.equal(cleanGoal({ goalType: 'deadline', title: 'Run' }), 'Pick a date');
assert.equal(cleanGoal({ goalType: 'checklist', title: 'Move', dueDate: '2027-13-01' }), 'That date is not valid');
assert.deepEqual(cleanGoal({ goalType: 'checklist', title: 'Move', target: 5 }), { title: 'Move' }, 'target ignored for checklists');
const t0 = Date.parse('2026-11-10T12:00:00Z');
assert.deepEqual(goalProgress({ goalType: 'amount', target: 4000, unit: '€', createdAt: t0 }, { sum: 2400, done: 0, total: 0 }, t0), { p: 0.6, label: '€2,400 of €4,000' });
assert.equal(goalProgress({ goalType: 'amount', target: 10, createdAt: t0 }, { sum: 99, done: 0, total: 0 }, t0).p, 1, 'capped');
assert.deepEqual(goalProgress({ goalType: 'checklist', createdAt: t0 }, { sum: 0, done: 4, total: 10 }, t0), { p: 0.4, label: '4 of 10 tasks' });
assert.equal(goalProgress({ goalType: 'checklist', createdAt: t0 }, { sum: 0, done: 0, total: 0 }, t0).p, 0, 'empty checklist');
assert.deepEqual(goalProgress({ goalType: 'deadline', dueDate: '2027-02-02', createdAt: t0 }, { sum: 0, done: 0, total: 0 }, t0).label, '12 weeks left');
assert.equal(goalProgress({ goalType: 'deadline', dueDate: '2026-11-11', createdAt: t0 }, { sum: 0, done: 0, total: 0 }, t0).label, '1 day left');
assert.equal(goalProgress({ goalType: 'deadline', dueDate: '2026-11-09', createdAt: t0 }, { sum: 0, done: 0, total: 0 }, t0).label, 'Overdue');

// invites
const inv = { creatorId: 'a', expiresAt: 1000 };
assert.ok(isRedeemable(inv, 'b', 999));
assert.ok(!isRedeemable(inv, 'b', 1000), 'expired');
assert.ok(!isRedeemable({ ...inv, usedAt: 1 }, 'b', 0), 'single use');
assert.ok(!isRedeemable(inv, 'a', 0), 'own code');
assert.ok(!isRedeemable(null, 'b', 0));
assert.equal(newCode(new Uint8Array([0, 1, 31, 32, 255, 7])).length, 6);
assert.equal(normalizeCode(' ab3k9z '), 'AB3K9Z');

// nickname
assert.equal(cleanNickname(' Bella 🌸 '), 'Bella 🌸');
assert.equal(cleanNickname('   '), null);
assert.equal(cleanNickname('x'.repeat(21)), null);
assert.equal(cleanNickname('🌸'.repeat(20)), '🌸'.repeat(20));

// hashing
assert.equal(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

// location parsing
const now = 1_700_000_000_000;
const ok = { lat: 53.3, lng: -6.2, accuracyM: 20, recordedAt: now - 1000 };
assert.equal(parsePoints({ points: [ok] }, now)?.length, 1);
assert.equal(parsePoints({ points: [ok, { ...ok, lat: 91 }, { ...ok, accuracyM: -1 }, { ...ok, recordedAt: now + 10 * 60_000 }, { lat: 'x' }] }, now)?.length, 1, 'bad points dropped');
assert.equal(parsePoints({ points: [{ ...ok, battery: 150 }] }, now)?.[0].battery, undefined, 'bad battery ignored');
assert.equal(parsePoints({}, now), null);
assert.equal(parsePoints({ points: new Array(201).fill(ok) }, now), null);

// distance: Dublin -> Belfast is ~140 km
const d = haversineM({ lat: 53.3498, lng: -6.2603 }, { lat: 54.5973, lng: -5.9301 });
assert.ok(d > 135_000 && d < 145_000, String(d));
assert.equal(haversineM({ lat: 1, lng: 1 }, { lat: 1, lng: 1 }), 0);
// calendar
const ev = { title: ' Dinner ', allDay: false, start: '2026-11-10T19:30:00Z', end: '2026-11-10T22:00:00Z', colorId: '3' };
const body = cleanEvent(ev, 'u1') as { summary: string; start: { dateTime: string } };
assert.equal(body.summary, 'Dinner');
assert.equal(body.start.dateTime, '2026-11-10T19:30:00.000Z');
assert.equal(cleanEvent({ ...ev, end: ev.start }, 'u1'), 'End must be after the start');
assert.equal(cleanEvent({ ...ev, title: ' ' }, 'u1'), 'Give the event a title (up to 200 characters)');
assert.equal(cleanEvent({ ...ev, colorId: '12' }, 'u1'), 'Pick one of the colours');
assert.equal(cleanEvent({ ...ev, end: '2026-12-31T00:00:00Z' }, 'u1'), 'Events can span at most a month');
assert.equal(cleanEvent({ title: 'x', allDay: true, start: '2026-11-11', end: '2026-11-11' }, 'u1'), 'End must be after the start');
assert.ok(typeof cleanEvent({ title: 'x', allDay: true, start: '2026-11-11', end: '2026-11-12' }, 'u1') === 'object');
assert.equal(cleanEvent({ title: 'x', allDay: true, start: '2026-02-30', end: '2026-03-02' }, 'u1'), 'End must be after the start');
const row = rowFromGoogle({ id: 'a', etag: 'e', summary: 'Pottery', colorId: '2', start: { dateTime: '2026-11-14T11:00:00+00:00' }, end: { dateTime: '2026-11-14T13:00:00+00:00' }, extendedProperties: { shared: { createdBy: 'u1' } } });
assert.deepEqual([row?.start, row?.allDay, row?.colorId, row?.createdBy], ['2026-11-14T11:00:00.000Z', false, '2', 'u1']);
assert.equal(rowFromGoogle({ id: 'a', status: 'cancelled' }), null);
assert.equal(rowFromGoogle({ id: 'a', colorId: '99', start: { date: '2026-11-14' }, end: { date: '2026-11-15' } })?.colorId, undefined);
assert.equal(rowFromGoogle({ id: 'a', start: { date: '2026-11-14' }, end: { date: '2026-11-15' } })?.title, '(No title)');
assert.equal(countdownText(7, 'our trip'), '7 days to our trip');
assert.equal(countdownText(1, 'our trip'), '1 day to our trip');
assert.equal(countdownText(0, 'our trip'), 'Today: our trip');
assert.equal(countdownText(3, 'our trip'), null);
const pic = 'c1/0f8fad5b-d9cb-469f-a165-70867728950e.jpg';
assert.deepEqual(cleanPost('c1', { kind: 'photo', mediaKey: pic }), { mediaKey: pic });
assert.equal(typeof cleanPost('c2', { kind: 'doodle', mediaKey: pic }), 'string'); // another couple's picture
assert.deepEqual(cleanPost('c1', { kind: 'note', text: ' hi ' }), { text: 'hi' });
assert.equal(typeof cleanPost('c1', { kind: 'note', text: 'x'.repeat(141) }), 'string');
assert.equal(predictPeriod(['2026-01-01']), null);
assert.equal(predictPeriod(['2026-01-29', '2026-01-01', '2026-02-28']), '2026-03-29'); // 28 and 30 days: average 29
assert.equal(predictPeriod(['2026-01-01', '2026-01-29', '2026-06-01']), '2026-06-29'); // a long gap is a missed entry, not a cycle
assert.deepEqual(periodsFrom([{ startDate: '2026-01-01', endDate: '2026-01-05' }], [{ date: '2026-01-02', flow: 3 }, { date: '2026-01-03', flow: 1 }, { date: '2026-02-01', flow: 2 }]), [{ startDate: '2026-01-01', endDate: '2026-01-05', flow: 'heavy' }]);
assert.deepEqual(cleanPeriods([{ startDate: '2026-01-01', endDate: '2026-01-05', flow: 'heavy' }, { startDate: 'x', endDate: 'y' }], false), [{ startDate: '2026-01-01', endDate: '2026-01-05' }]);
console.log('rules ok');

// milestones
assert.equal(daysBetween('2025-03-02', '2025-11-12'), 255);
assert.equal(cleanMilestone({ title: ' ', date: '2025-03-02' }), 'Give it a name (up to 60 characters)');
assert.equal(cleanMilestone({ title: 'Us', date: '2025-02-30' }), 'That date is not valid');
assert.deepEqual(cleanMilestone({ title: ' Us ', date: '2025-03-02' }), { title: 'Us', date: '2025-03-02' });
assert.deepEqual(nextOccurrence('2025-03-02', true, '2026-11-10'), { date: '2027-03-02', days: 112 });
assert.deepEqual(nextOccurrence('2025-03-02', true, '2027-03-02'), { date: '2027-03-02', days: 0 }, 'today counts');
assert.deepEqual(nextOccurrence('2028-06-01', true, '2026-11-10')?.date, '2028-06-01', 'future first date');
assert.deepEqual(nextOccurrence('2024-02-29', true, '2026-11-10')?.date, '2027-02-28', '29 Feb in a common year');
assert.equal(nextOccurrence('2025-03-02', false, '2026-11-10'), null, 'one-off has passed');
assert.deepEqual(nextOccurrence('2026-12-25', false, '2026-11-10'), { date: '2026-12-25', days: 45 });
assert.deepEqual(allDayBody({ title: 'Us', date: '2025-03-02', yearly: true, kind: 'milestone', createdBy: 'u' }).recurrence, ['RRULE:FREQ=YEARLY']);
assert.equal('recurrence' in allDayBody({ title: 'Run', date: '2026-12-31', kind: 'goal', createdBy: 'u' }), false);
assert.deepEqual(allDayBody({ title: 'Run', date: '2026-12-31', kind: 'goal', createdBy: 'u' }).end, { date: '2027-01-01' });

// pink graph grid
const g = heatGrid('2026-05-13'); // a Wednesday
assert.equal(g.length, 53);
assert.ok(g.every((w) => w.length === 7));
assert.equal(g[0][0], '2025-05-12'); // Monday, 52 weeks before this week's Monday
assert.equal(g[52][2], '2026-05-13');
assert.equal(g[52][3], null);
assert.equal(pinkShade(9), 4);
assert.equal(pinkShade(-1), 0);

// moments
import { cleanMoment, keyOk } from '../convex/rules.ts';
const U = '123e4567-e89b-12d3-a456-426614174000';
assert.ok(keyOk('c1', `c1/${U}.jpg`, false));
assert.ok(keyOk('c1', `c1/${U}-t.jpg`, true));
assert.ok(!keyOk('c1', `c2/${U}.jpg`, false)); // someone else's couple
assert.ok(!keyOk('c1', `c1/../x.jpg`, false));
assert.ok(!keyOk('c1', `c1/${U}.jpg`, true)); // not a thumbnail key
const one = { type: 'general' as const, mediaKeys: [`c1/${U}.jpg`], thumbKeys: [`c1/${U}-t.jpg`] };
assert.deepEqual(cleanMoment('c1', { ...one, caption: '  hi  ' }), { caption: 'hi' });
assert.equal(typeof cleanMoment('c1', { ...one, mediaKeys: [...one.mediaKeys, ...one.mediaKeys], thumbKeys: [...one.thumbKeys, ...one.thumbKeys] }), 'string'); // 2 photos only for outfit
assert.equal(typeof cleanMoment('c1', { ...one, type: 'outfit', mediaKeys: [], thumbKeys: [] }), 'string');
assert.equal(typeof cleanMoment('c2', one), 'string');
assert.equal(typeof cleanMoment('c1', { ...one, type: 'outfit', mediaKeys: [one.mediaKeys[0], one.mediaKeys[0]], thumbKeys: [one.thumbKeys[0], one.thumbKeys[0]] }), 'object');

// memories
const dublin6 = { lat: 53.3, lng: -6.25 };
assert.ok(isNewPlace(dublin6, [], []));
assert.ok(!isNewPlace(dublin6, [{ lat: 53.3005, lng: -6.25 }], []), 'near an earlier visit');
assert.ok(isNewPlace(dublin6, [{ lat: 53.4, lng: -6.25 }, {}], []), 'far visits and visits without a position do not count');
assert.ok(!isNewPlace(dublin6, [], [{ ...dublin6, radiusM: 150, isHome: true }]), 'inside a saved place');
assert.ok(!isNewPlace({ lat: 53.3, lng: -6.2519 }, [], [{ ...dublin6, radiusM: 400, isHome: false }]), 'saved place radius wider than 300 m');
assert.deepEqual(cleanMemory({ title: '  Howth  ', caption: ' ' }), { title: 'Howth' });
assert.equal(cleanMemory({ title: ' ' }), 'Give it a title');
assert.equal(thumbKey('c/abc.jpg'), 'c/abc-t.jpg');

// live sharing
assert.equal(liveEndsAt('timed', 15, 1000), 1000 + 15 * 60_000);
assert.equal(liveEndsAt('timed', 60, 0), 3_600_000);
assert.equal(liveEndsAt('timed', 7, 0), null, 'only 15 or 60 minutes');
assert.equal(liveEndsAt('timed', undefined, 0), null);
assert.equal(liveEndsAt('onMyWay', undefined, 5), 5 + LIVE_CAP_MS);
assert.equal(etaMin(1400, 2), 12, '1.4 km at 2 m/s');
assert.equal(etaMin(10, 20), 1, 'never shows 0 before arriving');
assert.equal(etaMin(1000, 0), etaMin(1000, 1.4), 'standing still counts as a slow walk');
assert.ok(arrived(120, 150) && !arrived(151, 150));
assert.deepEqual(liveCard({ name: 'Bella', dest: 'Home', distanceM: 1400, etaMin: 12, done: false, progress: 0.65 }), { title: 'Bella is on the way', text: '1.4 km · about 12 min · to Home', short: '12 min', progress: 65, done: false });
assert.equal(liveCard({ name: 'Bella', dest: '', distanceM: 480, etaMin: null, done: false, progress: 2 }).text, '480 m', 'no ETA or place yet');
assert.equal(liveCard({ name: 'Bella', dest: 'Home', distanceM: 40, etaMin: 0, done: true, progress: 1 }).title, 'Bella has arrived');

// bedtime stories
const AU = '0123456789abcdef-0123456789abcdef-0123'.slice(0, 36);
assert.ok(audioKeyOk('c1', `c1/${AU}.m4a`));
assert.ok(!audioKeyOk('c1', `c2/${AU}.m4a`) && !audioKeyOk('c1', `c1/${AU}.jpg`) && !audioKeyOk('c1', `c1/../${AU}.m4a`));
assert.deepEqual(cleanStory({ title: '  The Moon Fish ', seconds: 400.4 }), { title: 'The Moon Fish', seconds: 400 });
assert.equal(cleanStory({ title: ' ', seconds: 5 }), 'Give it a title');
assert.equal(cleanStory({ title: 'x', seconds: 0 }), 'Nothing recorded');
assert.equal((cleanStory({ title: 'x', seconds: 99999 }) as { seconds: number }).seconds, MAX_RECORD_S);
assert.equal(readSeconds(Array(300).fill('w').join(' ')), 120);
assert.ok(storyPrompt({ names: ['Arnav', 'Bella'], memories: ['Dublin canal'] }).includes('Arnav and Bella'));
assert.deepEqual(parseStory(`# "The Canal Boat"\n\n${'calm words '.repeat(40)}`)?.title, 'The Canal Boat');
assert.equal(parseStory('Title only'), null);
assert.equal(mmss(405), '6:45');
assert.equal(mmss(5), '0:05');
