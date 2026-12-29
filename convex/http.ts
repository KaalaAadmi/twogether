import { httpRouter } from 'convex/server';
import { internal } from './_generated/api';
import { httpAction } from './_generated/server';
import { sameString } from './aiRules';
import { parsePoints, sha256Hex } from './rules';

const http = httpRouter();

// Background uploads authenticate with the device upload key, not a Clerk token (PRD).
http.route({
  path: '/location',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    const key = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
    if (!/^[0-9a-f]{64}$/.test(key)) return new Response('unauthorized', { status: 401 });
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return new Response('bad json', { status: 400 });
    }
    const points = parsePoints(body, Date.now());
    if (!points) return new Response('bad body', { status: 400 });
    const uploadKeyHash = await sha256Hex(key);
    const ok = await ctx.runMutation(internal.devices.ingest, { uploadKeyHash, points });
    if (!ok) return new Response('unauthorized', { status: 401 });
    // The reply feeds the iOS lock-screen widget (glance) and tells the phone whether to stay in live-sharing accuracy.
    return Response.json({ glance: await ctx.runQuery(internal.devices.glance, { uploadKeyHash }), live: await ctx.runQuery(internal.live.sharing, { uploadKeyHash }) });
  }),
});

http.route({
  path: '/place-event',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    const key = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
    if (!/^[0-9a-f]{64}$/.test(key)) return new Response('unauthorized', { status: 401 });
    const b = (await req.json().catch(() => null)) as { placeId?: unknown; kind?: unknown; at?: unknown } | null;
    if (!b || typeof b.placeId !== 'string' || (b.kind !== 'enter' && b.kind !== 'exit') || typeof b.at !== 'number') return new Response('bad body', { status: 400 });
    const ok = await ctx.runMutation(internal.devices.placeEvent, { uploadKeyHash: await sha256Hex(key), placeId: b.placeId, kind: b.kind, at: b.at });
    return ok ? new Response(null, { status: 204 }) : new Response('unauthorized', { status: 401 });
  }),
});

// The partner's newest widget post, for a phone woken in the background.
http.route({
  path: '/latest-post',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    const key = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
    if (!/^[0-9a-f]{64}$/.test(key)) return new Response('unauthorized', { status: 401 });
    const found = await ctx.runQuery(internal.posts.forDevice, { uploadKeyHash: await sha256Hex(key) });
    return found ? Response.json(found) : new Response('unauthorized', { status: 401 });
  }),
});

// Google Calendar push: the body is empty, so only the headers matter. The channel token proves the ping is ours.
http.route({
  path: '/calendar-webhook',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    const channelId = req.headers.get('x-goog-channel-id'), token = req.headers.get('x-goog-channel-token');
    if (!channelId || !token) return new Response('unauthorized', { status: 401 });
    const ok = await ctx.runMutation(internal.calendar.ping, { channelId, token });
    return ok ? new Response(null, { status: 204 }) : new Response('unauthorized', { status: 401 });
  }),
});

// The worker on the home AI box (tools/ai-worker). It calls in; nothing ever connects to the box.
async function fromWorker(req: Request) {
  const secret = process.env.AI_WORKER_SECRET;
  if (!secret) return false;
  const got = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  return sameString(await sha256Hex(got), await sha256Hex(secret));
}

http.route({
  path: '/ai/next',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    if (!(await fromWorker(req))) return new Response('unauthorized', { status: 401 });
    const job = await ctx.runMutation(internal.ai.claim, {});
    return job ? Response.json(job) : new Response(null, { status: 204 });
  }),
});

http.route({
  path: '/ai/result',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    if (!(await fromWorker(req))) return new Response('unauthorized', { status: 401 });
    const b = (await req.json().catch(() => null)) as { id?: unknown; ok?: unknown; output?: unknown; error?: unknown } | null;
    if (!b || typeof b.id !== 'string' || typeof b.ok !== 'boolean') return new Response('bad body', { status: 400 });
    const output = JSON.stringify(b.output ?? null);
    const result = await ctx.runMutation(internal.ai.complete, {
      id: b.id, ok: b.ok, fromWorker: true,
      output: output.length <= 100_000 ? output : 'null', // far past any real batch: counts as invalid
      ...(typeof b.error === 'string' && { error: b.error }),
    });
    return Response.json({ result });
  }),
});

export default http;
