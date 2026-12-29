import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { useEffect } from 'react';

import { healthAvailable, readPeriods } from '@/lib/health';

/** While she is sharing, each launch re-reads Health Connect. No background reads. */
export function useCycleSync() {
  const mine = useQuery(api.cycle.mine, healthAvailable ? {} : 'skip');
  const upload = useMutation(api.cycle.upload);
  const level = mine?.active ? mine.level : null;
  useEffect(() => {
    if (level) readPeriods(level === 'dates_flow').then((read) => (read ? upload(read) : null)).catch(() => {});
  }, [level, upload]);
}
