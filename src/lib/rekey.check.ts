// Run: node src/lib/rekey.check.ts
import assert from 'node:assert/strict';
import { describeTry, withKeyRetry } from './rekey.ts';

async function run(statuses: number[], key: string | null, next: string | null | Error) {
  const sent: string[] = [];
  let renewals = 0;
  const out = await withKeyRetry(async (k) => ({ status: statuses[sent.push(k) - 1] }), key, async () => {
    renewals++;
    if (next instanceof Error) throw next;
    return next;
  });
  return { status: out.res?.status ?? null, rekeyed: out.rekeyed, sent, renewals };
}

assert.deepEqual(await run([200], 'old', 'new'), { status: 200, rekeyed: false, sent: ['old'], renewals: 0 });
assert.deepEqual(await run([401, 200], 'old', 'new'), { status: 200, rekeyed: true, sent: ['old', 'new'], renewals: 1 });
assert.deepEqual(await run([401, 401, 200], 'old', 'new'), { status: 401, rekeyed: true, sent: ['old', 'new'], renewals: 1 }, 'retries once, never loops');
assert.deepEqual(await run([401], 'old', null), { status: 401, rekeyed: false, sent: ['old'], renewals: 1 }, 'signed out: nothing to retry with');
assert.deepEqual(await run([401], 'old', new Error('offline')), { status: 401, rekeyed: false, sent: ['old'], renewals: 1 });
assert.deepEqual(await run([500], 'old', 'new'), { status: 500, rekeyed: false, sent: ['old'], renewals: 0 });
assert.deepEqual(await run([200], null, 'new'), { status: 200, rekeyed: true, sent: ['new'], renewals: 1 }, 'a missing key is registered');
assert.deepEqual(await run([], null, null), { status: null, rekeyed: false, sent: [], renewals: 1 });
assert.match(describeTry({ at: 0, status: 'offline', rekeyed: false }), /^Last try \d\d:\d\d: no connection$/);
assert.match(describeTry({ at: 0, status: 200, rekeyed: true }), /rejected this phone’s key, re-registered$/);
console.log('rekey ok');
