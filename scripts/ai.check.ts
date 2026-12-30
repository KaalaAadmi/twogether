// Run: node scripts/ai.check.ts — the home AI box: what a reply must look like, when a job is retried, when the cloud takes over.
import assert from 'node:assert/strict';
import { afterFailure, allowed, cloudFallbackDue, CLOUD_AFTER_MS, isStale, likedByBoth, naughtyPrompt, parseItems, parseStoryJson, sameKey, sameString, STALE_MS } from '../convex/aiRules.ts';

// stories
const text = 'Once upon a time. '.repeat(20);
assert.deepEqual(parseStoryJson({ title: ' Moon boat ', text }), { title: 'Moon boat', text: text.trim() });
for (const bad of [null, 'a story', [], { title: 'T' }, { title: '', text }, { title: 'x'.repeat(81), text }, { title: 'T', text: 'too short' }, { title: 'T', text: 5 }]) assert.equal(parseStoryJson(bad), null);

// tips: an object with items (JSON mode) or a bare array; bad items are dropped one by one
assert.deepEqual(parseItems('spicyTips', { items: [{ text: ' Whisper it. ' }, { text: '' }, { text: 'x'.repeat(201) }, 'nope', null] }), [{ text: 'Whisper it.' }]);
assert.deepEqual(parseItems('spicyTips', [{ text: 'Slow down.' }]), [{ text: 'Slow down.' }]);
for (const bad of [null, {}, { items: [] }, { items: 'no' }, [{ txt: 'x' }], 'text']) assert.equal(parseItems('spicyTips', bad), null);
assert.equal(parseItems('spicyTips', Array.from({ length: 50 }, (_, i) => ({ text: `Tip ${i}` })))!.length, 20, 'capped');

// dares
const dare = { title: 'Blind taste', description: 'Guess what I feed you.', context: 'together' };
assert.deepEqual(parseItems('dares', [dare]), [dare]);
for (const bad of [{ ...dare, context: 'later' }, { ...dare, title: '' }, { ...dare, description: 'x'.repeat(301) }, { ...dare, description: undefined }]) assert.equal(parseItems('dares', [bad]), null);

// position cards
const card = { title: 'Lazy Sunday', description: 'Side by side. Use a pillow.', difficulty: 2, tags: ['slow'] };
assert.deepEqual(parseItems('positions', [card]), [card]);
for (const bad of [{ ...card, difficulty: 0 }, { ...card, difficulty: 6 }, { ...card, difficulty: 2.5 }, { ...card, difficulty: '2' }, { ...card, tags: 'slow' }, { ...card, tags: [1] }, { ...card, tags: Array(7).fill('a') }, { ...card, description: '' }]) {
  assert.equal(parseItems('positions', [bad]), null);
}

// content rules
for (const bad of ['Dress as a schoolgirl', 'as teenagers', 'while the kids sleep', 'a 17 year old', 'fifteen-year-old', 'age play', 'without consent', 'force them down', 'while your partner is asleep', 'get drunk first', 'take shots', 'choke gently', 'trace it with a knife', 'while driving', 'somewhere in public']) {
  assert.ok(!allowed(bad), bad);
}
for (const fine of ['Fifteen minutes, no hands', 'A minor adjustment of the pillow', 'Sleep in late together', 'Drive each other wild', 'Sit by the fireplace', 'Ask before you start', 'Eighteen candles', 'A kiss to kindle it']) {
  assert.ok(allowed(fine), fine);
}
assert.equal(parseItems('dares', [{ ...dare, description: 'Get tipsy together.' }]), null);
assert.deepEqual(parseItems('positions', [{ ...card, tags: ['drunk'] }, card]), [card]);

assert.equal(sameKey('Ice & Feathers!'), sameKey('ice  feathers'));
assert.notEqual(sameKey('Ice'), sameKey('Feathers'));

// prompts carry likes and dislikes, and ask for an object
const p = naughtyPrompt('dares', { liked: ['Slow dance'], avoid: ['Ice and feathers'] });
assert.ok(p.includes('- Slow dance') && p.includes('Avoid things like these:\n- Ice and feathers') && p.includes('{"items":'));
assert.ok(!naughtyPrompt('spicyTips', {}).includes('Avoid things like these'));

// privacy: one partner's "want to try" never reaches a prompt
const want = (userId: string) => ({ userId, wantToTry: true, tried: false });
const library = [
  { show: 'Secret wish', marks: [want('a'), { userId: 'b', wantToTry: false, tried: false }] },
  { show: 'Same person twice', marks: [want('a'), want('a')] },
  { show: 'Mutual match', marks: [want('a'), want('b')] },
  { show: 'Tried it', marks: [{ userId: 'b', wantToTry: false, tried: true }] },
];
const sent = naughtyPrompt('positions', { liked: library.filter((c) => likedByBoth(c.marks)).map((c) => c.show) });
assert.ok(!sent.includes('Secret wish') && !sent.includes('Same person twice'));
assert.ok(sent.includes('- Mutual match') && sent.includes('- Tried it'));

// retries: a job left running over 10 minutes comes back, three attempts in all
const now = 1_000_000_000;
const job = { kind: 'story' as const, status: 'running', attempts: 1, createdAt: now - STALE_MS * 2, startedAt: now - STALE_MS };
assert.ok(isStale(job, now));
assert.ok(!isStale({ ...job, startedAt: now - STALE_MS + 1 }, now));
assert.ok(!isStale({ ...job, status: 'done' }, now));
assert.deepEqual([1, 2, 3, 4].map(afterFailure), ['queued', 'queued', 'failed', 'failed']);

// cloud fallback: a story no worker claimed within 2 minutes, only with a key; never naughty content
const waiting = { kind: 'story' as const, status: 'queued', attempts: 0, createdAt: now - CLOUD_AFTER_MS };
assert.ok(cloudFallbackDue(waiting, now, true));
assert.ok(!cloudFallbackDue(waiting, now - 1, true), 'not yet');
assert.ok(!cloudFallbackDue(waiting, now, false), 'no key');
assert.ok(!cloudFallbackDue({ ...waiting, attempts: 1 }, now, true), 'a worker had it');
assert.ok(!cloudFallbackDue({ ...waiting, status: 'running' }, now, true));
for (const kind of ['spicyTips', 'dares', 'positions'] as const) assert.ok(!cloudFallbackDue({ ...waiting, kind }, now, true), kind);

assert.ok(sameString('abc', 'abc') && !sameString('abc', 'abd') && !sameString('abc', 'ab') && !sameString('', 'a'));
console.log('ai ok');
