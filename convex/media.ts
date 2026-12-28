// Photos live in Cloudflare R2; Convex rows hold only the object key. Phones PUT straight to R2 with short-lived links from here.
import { v } from 'convex/values';
import { internalAction, mutation } from './_generated/server';
import { presign } from './presign';
import { memberOf, requireUser } from './users';

const cfg = () => {
  const { R2_ACCOUNT_ID: account, R2_ACCESS_KEY_ID: accessKey, R2_SECRET_ACCESS_KEY: secret, R2_BUCKET: bucket } = process.env;
  if (!account || !accessKey || !secret || !bucket) throw new Error('Photo storage is not set up yet');
  return { account, accessKey, secret, bucket };
};
const sign = (method: 'GET' | 'PUT' | 'DELETE', key: string, at: Date, expires: number) => {
  const c = cfg();
  return presign({ method, host: `${c.account}.r2.cloudflarestorage.com`, path: `/${c.bucket}/${key}`, accessKey: c.accessKey, secret: c.secret, region: 'auto', at, expires });
};

// Signed against the start of the hour, so a given photo's URL is identical for ~1-2 h: the image cache keeps working and list queries don't churn.
export const signGet = (key: string) => {
  const at = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000);
  return sign('GET', key, at, 7200);
};

// One full-size + one thumbnail upload link per photo.
export const uploadUrls = mutation({
  args: { count: v.number() },
  handler: async (ctx, { count }) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) throw new Error('Pair first');
    if (!Number.isInteger(count) || count < 1 || count > 2) throw new Error('1 or 2 photos');
    const out = [];
    for (let i = 0; i < count; i++) {
      const id = crypto.randomUUID();
      const key = `${member.coupleId}/${id}.jpg`, thumbKey = `${member.coupleId}/${id}-t.jpg`;
      out.push({ key, thumbKey, url: await sign('PUT', key, new Date(), 600), thumbUrl: await sign('PUT', thumbKey, new Date(), 600) });
    }
    return out;
  },
});

// One upload link for a recorded story (m4a).
export const audioUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const member = await memberOf(ctx, user._id);
    if (!member) throw new Error('Pair first');
    const key = `${member.coupleId}/${crypto.randomUUID()}.m4a`;
    return { key, url: await sign('PUT', key, new Date(), 900) };
  },
});

// Removes photos from R2 after a moment is deleted. A failed delete is only an orphaned object, so errors are swallowed.
// ponytail: orphans from an upload that never got posted still stay; add a bucket lifecycle rule if that ever adds up.
export const purge = internalAction({
  args: { keys: v.array(v.string()) },
  handler: async (_ctx, { keys }) => {
    await Promise.all(keys.map(async (k) => { try { await fetch(await sign('DELETE', k, new Date(), 300), { method: 'DELETE' }); } catch { /* orphan */ } }));
  },
});
