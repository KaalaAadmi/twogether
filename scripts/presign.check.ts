// Run: node scripts/presign.check.ts  (AWS's documented presigned-GET example)
import assert from 'node:assert/strict';
import { presign } from '../convex/presign.ts';

const url = await presign({
  method: 'GET', host: 'examplebucket.s3.amazonaws.com', path: '/test.txt', region: 'us-east-1', at: new Date('2013-05-24T00:00:00Z'), expires: 86400,
  accessKey: 'AKIAIOSFODNN7EXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
});
assert.ok(url.endsWith('X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404'), url);
console.log('presign ok');
