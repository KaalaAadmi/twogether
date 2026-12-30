import { dublinDate } from '@convex/rules';
import { Pressable, Text } from 'react-native';

import { useNow } from '@/lib/now';

// "Ask for new ones" from the home AI box, once a day per kind. The naughty screens own the server calls.
export function AskMore({ state, onAsk }: { state?: { pending: boolean; askedAt: number | null }; onAsk: () => void }) {
  const now = useNow();
  if (!state) return null;
  const used = !!state.askedAt && dublinDate(state.askedAt) === dublinDate(now);
  const off = state.pending || used;
  const label = state.pending ? 'New ones are on the way…' : used ? 'Asked today. Again tomorrow.' : 'Ask for new ones';
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: off }} disabled={off} onPress={onAsk} style={{ opacity: off ? 0.5 : 1 }} className="min-h-12 items-center justify-center rounded-2xl bg-soft">
      <Text accessibilityLiveRegion="polite" className="font-bold text-ink">{label}</Text>
    </Pressable>
  );
}
