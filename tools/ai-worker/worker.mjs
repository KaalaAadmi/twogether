// The home AI box worker: pulls jobs from Convex, runs each prompt on the local model, posts the reply back.
// Nothing connects to this machine. Node 22+, no dependencies.
import { setTimeout as sleep } from 'node:timers/promises';

try { process.loadEnvFile(new URL('.env', import.meta.url)); } catch {} // in Docker the variables come from compose
const { CONVEX_SITE_URL, AI_WORKER_SECRET, LLM_BASE_URL, LLM_MODEL } = process.env;
for (const [k, v] of Object.entries({ CONVEX_SITE_URL, AI_WORKER_SECRET, LLM_BASE_URL, LLM_MODEL })) {
  if (!v) { console.error(`Set ${k} (see .env.example)`); process.exit(1); }
}

const POLL_MS = 15_000, IDLE_MS = 120_000, IDLE_AFTER = 10, MAX_BACKOFF_MS = 300_000;
const MODEL_MS = 9 * 60_000; // the server takes a job back after 10
const log = (...a) => console.log(new Date().toISOString(), ...a); // never prompts or replies: they're private

const convex = (path, body) =>
  fetch(`${CONVEX_SITE_URL.replace(/\/$/, '')}${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${AI_WORKER_SECRET}`, 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(30_000),
  });

// The reply's JSON, whatever the model wrapped it in (thinking, code fences, a sentence before it).
function json(reply) {
  const s = reply.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const from = s.search(/[[{]/), to = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
  return JSON.parse(s.slice(from, to + 1));
}

// shortcut: not streamed, so Node gives up on a reply that takes over 5 minutes; stream it if the box is that slow.
async function runModel(prompt) {
  const signal = AbortSignal.timeout(MODEL_MS);
  const ask = (extra) =>
    fetch(`${LLM_BASE_URL.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: LLM_MODEL, messages: [{ role: 'user', content: prompt }], temperature: 0.9, stream: false, ...extra }),
      signal,
    });
  let res = await ask({ response_format: { type: 'json_object' } });
  if (res.status === 400) res = await ask(); // a server without JSON mode
  if (!res.ok) throw new Error(`model server said ${res.status}`);
  return json((await res.json()).choices?.[0]?.message?.content ?? '');
}

// Claiming with the model down would use up every job's three attempts in seconds, so look before asking.
async function modelUp() {
  const res = await fetch(`${LLM_BASE_URL.replace(/\/$/, '')}/models`, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!res?.ok) throw new Error(`model server ${res ? `said ${res.status}` : 'is not answering'}`);
}

// The work is done by now, so try hard to deliver it rather than let the job time out and run again.
async function report(body) {
  for (let i = 1; ; i++) {
    try {
      const res = await convex('/ai/result', body);
      if (!res.ok) throw new Error(`Convex said ${res.status}`);
      return (await res.json()).result;
    } catch (e) {
      if (i === 5) throw e;
      await sleep(i * 5_000);
    }
  }
}

log(`polling ${CONVEX_SITE_URL} for ${LLM_MODEL}`);
let empty = 0, backoff = 0, connected = false;
for (;;) {
  try {
    await modelUp();
    const res = await convex('/ai/next');
    if (res.status !== 204 && !res.ok) throw new Error(`Convex said ${res.status}${res.status === 401 ? ' (check AI_WORKER_SECRET)' : ''}`);
    if (!connected) log('connected');
    connected = true;
    backoff = 0;
    if (res.status === 204) {
      await sleep(++empty >= IDLE_AFTER ? IDLE_MS : POLL_MS);
      continue;
    }
    empty = 0;
    const job = await res.json();
    log('job', job.id, job.kind);
    let body;
    try {
      body = { id: job.id, ok: true, output: await runModel(job.prompt) };
    } catch (e) {
      // A parse error quotes the reply, so it is replaced.
      body = { id: job.id, ok: false, error: e instanceof SyntaxError ? 'reply was not JSON' : String(e.message ?? e).slice(0, 200) };
      log('model failed:', body.error);
    }
    log('job', job.id, await report(body));
    if (!body.ok) await sleep(POLL_MS); // a wrong model name or a crash mid-run: don't spin through the queue
  } catch (e) {
    connected = false;
    backoff = Math.min(backoff * 2 || POLL_MS, MAX_BACKOFF_MS);
    log(`${e.cause?.code ?? e.message}; retrying in ${backoff / 1000}s`);
    await sleep(backoff);
  }
}
