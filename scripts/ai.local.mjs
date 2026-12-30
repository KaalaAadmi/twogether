// Local run of the AI box path: real backend functions, the real worker, a fake model server. Enqueue to saved row.
// Needs a LOCAL Convex backend (never run against a shared one; it creates and unpairs test couples) with no other
// couples in it. In a spare clone:
//   CONVEX_AGENT_MODE=anonymous npx convex dev                  (leave running)
//   npx convex env set CLERK_JWT_ISSUER_DOMAIN https://example.clerk.accounts.dev
//   npx convex env set AI_WORKER_SECRET local-secret
//   node scripts/ai.local.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { ConvexHttpClient } from 'convex/browser';
import { api, internal } from '../convex/_generated/api.js';

const { adminKey, ports } = JSON.parse(readFileSync('.convex/local/default/config.json', 'utf8'));
const URL_ = `http://127.0.0.1:${ports.cloud}`, SITE = `http://127.0.0.1:${ports.site}`, SECRET = 'local-secret';
const run = Date.now();
const as = (name) => {
  const c = new ConvexHttpClient(URL_);
  c.setAdminAuth(adminKey, { subject: `${name}-${run}`, issuer: 'local' });
  return c;
};
const admin = new ConvexHttpClient(URL_);
admin.setAdminAuth(adminKey);
const post = (path, body, secret = SECRET) =>
  fetch(SITE + path, { method: 'POST', headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const until = async (what, f) => {
  for (let i = 0; i < 300; i++) {
    if (await f()) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`timed out: ${what}`);
};
const step = (s) => console.log('ok', s);

async function couple(a, b) {
  const [x, y] = [as(a), as(b)];
  await x.mutation(api.users.ensure, { name: a });
  await y.mutation(api.users.ensure, { name: b });
  const code = await x.mutation(api.pairing.createInvite, {});
  await y.mutation(api.pairing.redeemInvite, { code });
  return [x, y];
}

// The fake model: fixed JSON per kind, wrapped the way real models like to wrap it.
const prompts = [];
const REPLIES = {
  story: { title: 'The Paper Boat', text: 'They drifted off. '.repeat(30) },
  tips: { items: [{ text: 'Trade a slow back rub.' }, { text: 'Get drunk first.' }] },
  dares: { items: [{ title: 'Candle hour', description: 'No phones for an hour.', context: 'together' }] },
  positions: { items: [{ title: 'Lazy Sunday', description: 'Side by side, with a pillow.', difficulty: 1, tags: ['slow'] }] },
};
let modelDown = true, modelChecks = 0;
const model = createServer(async (req, res) => {
  if (req.method === 'GET') { // the worker's "is the model up?"
    modelChecks++;
    res.statusCode = modelDown ? 503 : 200;
    return res.end('{}');
  }
  let raw = '';
  for await (const c of req) raw += c;
  const prompt = JSON.parse(raw).messages[0].content;
  prompts.push(prompt);
  const kind = prompt.includes('bedtime story') ? 'story' : prompt.includes('flirty tips') ? 'tips' : prompt.includes('dares') ? 'dares' : 'positions';
  res.end(JSON.stringify({ choices: [{ message: { content: `<think>{x}</think>\n\`\`\`json\n${JSON.stringify(REPLIES[kind])}\n\`\`\`` } }] }));
});
await new Promise((r) => model.listen(0, r));

assert.equal((await post('/ai/next', {}, 'wrong')).status, 401);
assert.equal((await post('/ai/result', { id: 'x', ok: true }, '')).status, 401);
step('wrong secret refused');

// Clear anything an earlier run left queued.
for (let r = await post('/ai/next', {}); r.status !== 204; r = await post('/ai/next', {})) await post('/ai/result', { id: (await r.json()).id, ok: true, output: null });

const [ada, bo] = await couple('Adaxyz', 'Boqrs');
const [cy] = await couple('Cy', 'Di');
await admin.mutation(internal.naughty.seed, {});
await ada.mutation(api.naughty.addTip, { text: 'Meet at Zanzibar Street' });
const typed = (await ada.query(api.naughty.tips, {})).find((t) => t.mine);
await ada.mutation(api.naughty.vote, { tipId: typed._id, vote: 1 });

await ada.mutation(api.stories.generate, {});
await bo.mutation(api.stories.generate, {}); // one at a time: returns the same job
for (const kind of ['spicyTips', 'dares', 'positions']) await ada.mutation(api.naughty.askForMore, { kind });
await assert.rejects(bo.mutation(api.naughty.askForMore, { kind: 'dares' }), /on the way/);
assert.equal((await ada.query(api.stories.writing, {})).status, 'queued');
step('queued');

const worker = spawn('node', ['tools/ai-worker/worker.mjs'], {
  env: { ...process.env, CONVEX_SITE_URL: SITE, AI_WORKER_SECRET: SECRET, LLM_BASE_URL: `http://127.0.0.1:${model.address().port}/v1`, LLM_MODEL: 'fake' },
  stdio: ['ignore', 'inherit', 'inherit'],
});
try {
  await until('the worker finds the model down', () => modelChecks > 0);
  await new Promise((r) => setTimeout(r, 1000));
  assert.equal((await ada.query(api.stories.writing, {})).status, 'queued');
  assert.ok((await Promise.all(['spicyTips', 'dares', 'positions'].map((kind) => ada.query(api.naughty.asked, { kind })))).every((a) => a.pending));
  assert.equal(prompts.length, 0);
  step('model down: nothing claimed');
  modelDown = false; // the worker is in its 15 s backoff
  await until('all jobs done', async () =>
    (await ada.query(api.stories.writing, {})).status === 'done' &&
    !(await Promise.all(['spicyTips', 'dares', 'positions'].map((kind) => ada.query(api.naughty.asked, { kind })))).some((a) => a.pending));
} finally {
  worker.kill();
}

assert.equal((await ada.query(api.stories.list, {})).written[0].title, 'The Paper Boat');
assert.equal(prompts.length, 4);
const tips = await ada.query(api.naughty.tips, {});
assert.ok(tips.some((t) => t.text === 'Trade a slow back rub.') && !tips.some((t) => /drunk/.test(t.text)));
const dare = (await ada.query(api.naughty.dares, {})).find((d) => d.ai);
const card = (await ada.query(api.naughty.positions, {})).find((p) => p.ai);
assert.ok(dare && card && card.title === 'Lazy Sunday');
assert.ok((await ada.query(api.ai.status, {})).lastSeenAt > run);
step('enqueue -> worker -> saved rows; unsafe item dropped');

const naughtyPrompts = prompts.filter((p) => !p.includes('bedtime story')).join('\n');
assert.ok(!/Adaxyz|Boqrs|Zanzibar/.test(naughtyPrompts), 'a name or typed tip reached a prompt');
assert.ok(prompts.some((p) => p.includes('Adaxyz')), 'the story uses names');
step('no personal data in naughty prompts');

assert.ok(!(await cy.query(api.naughty.dares, {})).some((d) => d.ai));
assert.ok(!(await cy.query(api.naughty.positions, {})).some((p) => p.ai));
assert.ok(!(await cy.query(api.naughty.tips, {})).some((t) => t.text === 'Trade a slow back rub.'));
await assert.rejects(cy.mutation(api.naughty.completeDare, { id: dare._id }));
await assert.rejects(cy.mutation(api.naughty.skipDare, { id: dare._id }));
await assert.rejects(cy.mutation(api.naughty.mark, { positionId: card._id, tried: true }));
await assert.rejects(cy.mutation(api.naughty.skipPosition, { id: card._id }));
step('another couple sees and touches nothing');

await assert.rejects(ada.mutation(api.naughty.askForMore, { kind: 'dares' }), /once a day/);
await ada.mutation(api.naughty.skipDare, { id: dare._id });
assert.ok(!(await ada.query(api.naughty.dares, {})).some((d) => d.ai));
assert.ok((await bo.query(api.naughty.dares, {})).some((d) => d.ai));
await ada.mutation(api.naughty.mark, { positionId: card._id, tried: true });
const wished = (await ada.query(api.naughty.positions, {})).find((p) => !p.ai);
await ada.mutation(api.naughty.mark, { positionId: wished._id, wantToTry: true }); // only Ada: private
step('once a day; "Not for us" hides it for me only');

// The daily top-up, then the same cards again: deduped, and the dislikes and likes are in the prompts.
await admin.mutation(internal.ai.daily, {});
const jobs = [];
await until('daily jobs', async () => {
  const r = await post('/ai/next', {});
  if (r.status === 200) jobs.push(await r.json());
  return jobs.length >= 6; // three pools, two couples
});
assert.ok(jobs.some((j) => j.kind === 'dares' && j.prompt.includes('Avoid things like these:\n- No phones for an hour.')));
assert.ok(jobs.some((j) => j.kind === 'positions' && j.prompt.includes('Lazy Sunday: Side by side')));
assert.ok(!jobs.some((j) => j.prompt.includes(wished.description)), 'a one-sided want reached a prompt');
const before = (await ada.query(api.naughty.positions, {})).length;
const mine = jobs.find((j) => j.kind === 'positions' && j.input.liked.length);
assert.equal((await (await post('/ai/result', { id: mine.id, ok: true, output: REPLIES.positions })).json()).result, 'saved');
assert.equal((await ada.query(api.naughty.positions, {})).length, before);
assert.equal((await (await post('/ai/result', { id: mine.id, ok: true, output: REPLIES.positions })).json()).result, 'ignored');
step('daily top-up; repeats deduped; duplicate result ignored');

// Invalid output three times fails the job.
const late = jobs.find((j) => j.kind === 'dares' && j.input.avoid.length); // Ada and Bo's
const bad = jobs.find((j) => j.id !== mine.id && j.id !== late.id);
for (let attempt = 1; attempt <= 3; attempt++) {
  assert.equal((await (await post('/ai/result', { id: bad.id, ok: true, output: { items: 'nope' } })).json()).result, 'rejected');
  if (attempt < 3) assert.equal((await (await post('/ai/next', {})).json()).id, bad.id);
}
assert.equal((await post('/ai/next', {})).status, 204);
step('invalid output: three attempts, then failed');

await ada.mutation(api.pairing.unpair, {});
await until('purge', async () => (await (await post('/ai/result', { id: late.id, ok: true, output: REPLIES.dares })).json()).result === 'ignored');
step('a result after unpair is dropped');
await cy.mutation(api.pairing.unpair, {}); // leave no active couple: the next run's daily top-up would queue for it
model.close();
console.log('local run ok');
