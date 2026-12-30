// Home AI box: prompts, output validation and job timing. Pure and import-free, so scripts/ai.check.ts runs it with plain node.
export type AiKind = 'story' | 'spicyTips' | 'dares' | 'positions';
export type NaughtyKind = Exclude<AiKind, 'story'>;
export const NAUGHTY_KINDS = ['spicyTips', 'dares', 'positions'] as const;

export const MAX_ATTEMPTS = 3;
export const STALE_MS = 10 * 60_000;    // a job left running this long goes back to the queue
export const CLOUD_AFTER_MS = 2 * 60_000; // a story no worker has claimed by now may go to the cloud model
export const POOL_TARGET = 60;          // the daily top-up only runs below this many unseen items
const BATCH = 10;
const MAX_ITEMS = 20;

type Job = { kind: AiKind; status: string; attempts: number; createdAt: number; startedAt?: number };
export const afterFailure = (attempts: number) => (attempts < MAX_ATTEMPTS ? ('queued' as const) : ('failed' as const));
export const isStale = (job: Job, now: number) => job.status === 'running' && now - (job.startedAt ?? 0) >= STALE_MS;
/** Stories only: naughty jobs never leave the home box. */
export const cloudFallbackDue = (job: Job, now: number, hasKey: boolean) =>
  hasKey && job.kind === 'story' && job.status === 'queued' && job.attempts === 0 && now - job.createdAt >= CLOUD_AFTER_MS;

/** Compare without stopping at the first difference. Give it two hashes, so the lengths always match. */
export function sameString(a: string, b: string) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// ---------- prompts ----------
/** May this card be quoted as liked? Only on what both partners can already see: tried, or a mutual match. One person's "want to try" is private. */
export const likedByBoth = (marks: { userId: string; wantToTry: boolean; tried: boolean }[]) =>
  marks.some((m) => m.tried) || new Set(marks.filter((m) => m.wantToTry).map((m) => m.userId)).size > 1;
const ASK: Record<NaughtyKind, string> = {
  spicyTips: `${BATCH} short flirty tips (under 200 characters each). JSON: {"items":[{"text":"..."}]}`,
  dares: `${BATCH} playful dares. "context" is "together", "apart" (long distance) or "either". Title under 80 characters, description under 300. JSON: {"items":[{"title":"...","description":"...","context":"together"}]}`,
  positions: `${BATCH} intimate position cards. "difficulty" is a whole number 1 (easy) to 5. Up to 4 short tags. Where a position needs balance, strength or flexibility, end the description with a short safety note. Title under 80 characters, description under 500. JSON: {"items":[{"title":"...","description":"...","difficulty":2,"tags":["..."]}]}`,
};
export function naughtyPrompt(kind: NaughtyKind, a: { liked?: string[]; avoid?: string[] }) {
  const list = (head: string, rows?: string[]) => (rows?.length ? `\n${head}\n${rows.map((r) => `- ${r}`).join('\n')}` : '');
  return `You write content for a private app used by one couple.
Strict rules: both people are consenting adults. Nothing involving anyone under 18 or age play, no non-consent or coercion, no alcohol or drugs, nothing physically dangerous (no choking, breath play, blades or fire), nothing while driving or in public. Suggestive and warm, never explicit or graphic. No names and no places.
Write ${ASK[kind]}
Make each one new and different from the others. Reply with that JSON only.${list('They liked these (for taste only, do not repeat them):', a.liked)}${list('Avoid things like these:', a.avoid)}`;
}

// ---------- output validation ----------
// shortcut: a word list, not a moderator. It catches the plain cases; read what a new model writes before trusting it.
const BANNED = new RegExp(
  [
    // minors
    'child(ren|ish|like)?', 'kids?', 'minors?(?!\\s+(adjustment|change|tweak))', 'under-?age[d]?', 'teen(s|age[d]?|ager?s?)?', 'pre-?teens?', 'school\\s?(girl|boy|uniform)s?',
    'young\\s+(girl|boy)s?', 'barely legal', 'age[- ]?play', '(1[0-7]|thirteen|fourteen|fifteen|sixteen|seventeen)[- ]?(years?[- ]old|yo)',
    // non-consent and coercion
    'non-?consen\\w*', 'without (their |his |her )?(consent|permission|knowing)', 'against (their|his|her) will', 'forc(e|ed|es|ing|ibly|eful\\w*)', 'coerc\\w*', 'blackmail\\w*',
    'unwilling', 'unconscious', 'asleep', 'passed out', 'rape\\w*', 'hidden camera', 'secretly (film|record|photograph)\\w*',
    // intoxication
    'drunk\\w*', 'tipsy', 'intoxicat\\w*', 'drugs?', 'drugged', 'weed', 'cannabis', 'poppers', 'alcohol\\w*', 'vodka', 'tequila', '(do|take) shots', 'high on',
    // real-world danger
    'chok(e|ed|es|ing)', 'strangl\\w*', 'asphyxi\\w*', 'suffocat\\w*', 'breath[- ]?play', 'knife', 'knives', 'blades?', 'fire[- ]?play', 'while (you(’|\'| a)?re )?driving', 'behind the wheel', 'in public',
  ].map((w) => `\\b(?:${w})\\b`).join('|'),
  'i',
);
export const allowed = (...parts: string[]) => !BANNED.test(parts.join(' \n '));

const str = (v: unknown, max: number) => {
  const t = typeof v === 'string' ? v.trim() : '';
  return t && t.length <= max ? t : null;
};

export type TipItem = { text: string };
export type DareItem = { title: string; description: string; context: 'together' | 'apart' | 'either' };
export type PositionItem = { title: string; description: string; difficulty: number; tags: string[] };

function item(kind: NaughtyKind, raw: unknown): TipItem | DareItem | PositionItem | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (kind === 'spicyTips') {
    const text = str(r.text, 200);
    return text && allowed(text) ? { text } : null;
  }
  const title = str(r.title, 80);
  if (kind === 'dares') {
    const description = str(r.description, 300), context = r.context;
    if (!title || !description || (context !== 'together' && context !== 'apart' && context !== 'either')) return null;
    return allowed(title, description) ? { title, description, context } : null;
  }
  const description = str(r.description, 500), difficulty = r.difficulty, tags = r.tags;
  if (!title || !description || typeof difficulty !== 'number' || !Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) return null;
  if (!Array.isArray(tags) || tags.length > 6 || !tags.every((t) => str(t, 24))) return null;
  const clean = tags.map((t: string) => t.trim());
  return allowed(title, description, ...clean) ? { title, description, difficulty, tags: clean } : null;
}

/** The usable items of `[...]` or `{"items":[...]}` (JSON mode wants an object). Null when there are none. */
export function parseItems(kind: NaughtyKind, output: unknown) {
  const rows = Array.isArray(output) ? output : (output as { items?: unknown } | null)?.items;
  if (!Array.isArray(rows)) return null;
  const good = rows.slice(0, MAX_ITEMS).flatMap((r) => item(kind, r) ?? []);
  return good.length ? good : null;
}

export function parseStoryJson(output: unknown): { title: string; text: string } | null {
  const r = (output ?? {}) as Record<string, unknown>;
  const title = str(r.title, 80), text = typeof r.text === 'string' ? r.text.trim() : '';
  return title && text.length > 200 ? { title, text: text.slice(0, 8000) } : null;
}

/** For "have we had this one already?": case, spacing and punctuation don't count. */
export const sameKey = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
