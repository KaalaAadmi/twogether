// A rejected upload key is replaced once, then the request is retried once. Pure: checked by rekey.check.ts.

/** `renew` gets the rejected key and returns a new one, or null when this phone can't register right now. */
export async function withKeyRetry<R extends { status: number }>(send: (key: string) => Promise<R>, key: string | null, renew: (used: string | null) => Promise<string | null>) {
  const fresh = () => renew(key).catch(() => null);
  if (!key) {
    const k = await fresh();
    return { res: k ? await send(k) : null, rekeyed: !!k }; // null = there is no key to send with
  }
  const res = await send(key);
  const k = res.status === 401 ? await fresh() : null;
  return { res: k ? await send(k) : res, rekeyed: !!k };
}

/** The last location upload, as shown in Background health. */
export type LastTry = { at: number; status: number | 'offline' | 'no-key'; rekeyed: boolean };

export function describeTry({ at, status, rekeyed }: LastTry): string {
  const what =
    status === 'offline' ? 'no connection'
      : status === 'no-key' ? 'this phone has no upload key yet'
        : status === 401 ? (rekeyed ? 'server still rejects this phone’s new key' : 'server rejected this phone’s key')
          : status >= 300 ? `server error ${status}`
            : rekeyed ? 'server rejected this phone’s key, re-registered' : 'sent';
  const time = new Date(at).toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `Last try ${time}: ${what}`;
}
