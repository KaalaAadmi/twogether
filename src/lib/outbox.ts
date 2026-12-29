import { randomUUID } from 'expo-crypto';
import KV from 'expo-sqlite/kv-store';
import { api } from '@convex/_generated/api';
import type { ConvexReactClient } from 'convex/react';

// Edits made while offline survive a force-quit: each is written here first and removed once the server answers.
// Convex replays its own in-memory queue on reconnect; this covers the app being killed in between.
// Repeats are safe: addBlock/contribute carry a client id the server remembers; editBlock and setBought are last-write-wins.
const FNS = { 'notes.addBlock': api.notes.addBlock, 'notes.editBlock': api.notes.editBlock, 'notes.setBought': api.notes.setBought, 'goals.contribute': api.goals.contribute } as const;
type Name = keyof typeof FNS;
type Entry = { id: string; name: Name; args: Record<string, unknown> };
const KEYED = new Set<Name>(['notes.addBlock', 'goals.contribute']);
const KEY = 'outbox';

const read = async (): Promise<Entry[]> => {
  try {
    return JSON.parse((await KV.getItem(KEY)) ?? '[]');
  } catch {
    return []; // corrupt: discard
  }
};
// One read-modify-write at a time, so two quick edits can't overwrite each other's journal entry.
let lock: Promise<unknown> = Promise.resolve();
const edit = (f: (e: Entry[]) => Entry[]) => (lock = lock.then(async () => KV.setItem(KEY, JSON.stringify(f(await read())))).catch(() => {}));
const remove = (id: string) => edit((e) => e.filter((x) => x.id !== id));

/** Wraps a mutation: journals it, runs it, un-journals it when it settles. A server error still rejects to the caller. */
export function queued<A extends Record<string, unknown>>(name: Name, mutate: (a: A) => Promise<unknown>) {
  return async (args: A) => {
    const id = randomUUID();
    const full = { ...args, ...(KEYED.has(name) ? { clientId: id } : {}) } as A;
    await edit((e) => [...e, { id, name, args: full }]);
    try {
      return await mutate(full);
    } finally {
      await remove(id);
    }
  };
}

let replayed = false;
/** Once per launch: re-sends whatever the last session left behind. Entries already in flight are harmless (same client id). */
export async function replayOutbox(client: ConvexReactClient) {
  if (replayed) return;
  replayed = true;
  for (const e of await read()) await client.mutation(FNS[e.name] as typeof api.notes.addBlock, e.args as never).catch(() => {}).finally(() => remove(e.id));
}
