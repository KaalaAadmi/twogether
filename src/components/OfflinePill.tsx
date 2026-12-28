import { useConvexConnectionState } from 'convex/react';
import { Text } from 'react-native';

// Convex queues mutations in memory while the socket is down and replays them in order, once each, on reconnect.
// List, wish and goal edits are also journaled in src/lib/outbox.ts, so a force-quit while offline doesn't lose them.
export function OfflinePill() {
  const s = useConvexConnectionState();
  if (s.isWebSocketConnected || !s.hasEverConnected) return null;
  const n = s.inflightMutations;
  return (
    <Text accessibilityRole="alert" className="self-start rounded-full bg-soft px-3 py-1.5 text-xs font-semibold text-muted">
      {n > 0 ? `Offline. ${n} change${n === 1 ? '' : 's'} will sync when you're back` : 'Offline. Changes will sync when you\u2019re back'}
    </Text>
  );
}
