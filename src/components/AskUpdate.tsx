import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';

import { clockSince } from '@/lib/freshness';
import { useNow } from '@/lib/now';

const WAIT_MS = 60_000;

/** The "Update" button's brain: `ask()` returns a message to toast when nothing was sent; `line` is the request's progress. */
export function useAskUpdate(lastAt: number | undefined) {
  const request = useMutation(api.refresh.request);
  const last = useQuery(api.refresh.status);
  // Tick fast only while an ask is open: the Map screen stays mounted.
  const now = useNow(last && !last.answeredAt ? 5_000 : 30_000);

  const ask = async () => {
    try {
      const r = await request();
      if (r.sent) return null;
      return r.reason === 'cap' ? 'That’s a lot of asking. Try again in a while' : 'Just asked. Try again in a moment';
    } catch {
      return 'Couldn’t reach the server. Check your connection';
    }
  };

  let line: string | null = null;
  let asking = false;
  if (last?.answeredAt) line = now - last.answeredAt < 2 * 60_000 ? 'Updated just now' : null;
  else if (last && now - last.requestedAt < WAIT_MS) {
    line = 'Asking…';
    asking = true;
  } else if (last && now - last.requestedAt < 10 * 60_000) {
    line = `No answer from their phone.${lastAt ? ` Last seen ${clockSince(lastAt, now)}.` : ''} It may be off, TwoGether may be force-quit, or Low Power Mode may be on.`;
  }
  return { ask, line, asking };
}
