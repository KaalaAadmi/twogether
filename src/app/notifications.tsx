import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { ScrollView, Switch, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Group, Label, Row } from '@/components/ui';
import type { GlyphName } from '@/lib/glyphs';

// Mockup `settings-notif`. Keys match PREFS in convex/pairing.ts and the `pref` passed to push.send; absent = on (countdowns, sharePrompt: off).
const SECTIONS: { label: string; rows: { key: string; icon: GlyphName; title: string; sub?: string; off?: boolean }[] }[] = [
  { label: 'Location', rows: [{ key: 'place', icon: 'pin', title: 'Arrives & leaves', sub: '“Someone got home”' }, { key: 'onway', icon: 'nav', title: 'On my way', sub: 'Live sharing' }, { key: 'sharePrompt', icon: 'pin', title: 'Ask me to share', sub: 'If my phone can’t answer in the background, show me a notification to share', off: true }] },
  { label: 'Connection', rows: [{ key: 'nudge', icon: 'heart', title: 'Nudges' }, { key: 'outfit', icon: 'shirt', title: 'Outfit checks', sub: 'Urgent' }, { key: 'comments', icon: 'msg', title: 'Comments & reactions' }, { key: 'posts', icon: 'img', title: 'Widget photos & notes' }, { key: 'recordings', icon: 'mic', title: 'Story recordings' }, { key: 'memories', icon: 'heart', title: 'New place together', sub: 'Offer to save it to Memories' }] },
  { label: 'Calendar', rows: [{ key: 'events', icon: 'cal', title: 'New & changed events' }, { key: 'countdowns', icon: 'cake', title: 'Countdowns', off: true }] },
];

export default function Notifications() {
  const me = useQuery(api.users.me);
  const set = useMutation(api.pairing.setPref);
  const prefs = me?.member?.notificationPrefs ?? {};
  return (
    <ScrollView className="bg-bg" contentContainerClassName="px-4 pb-10" contentInsetAdjustmentBehavior="automatic">
      {SECTIONS.map((s) => (
        <View key={s.label}>
          <Label>{s.label}</Label>
          <Group>
            {s.rows.map((r) => (
              <Row key={r.key} icon={r.icon} title={r.title} sub={r.sub}
                right={<Switch accessibilityLabel={r.title} className="self-center" value={prefs[r.key] ?? !r.off} onValueChange={(on) => void set({ key: r.key, on }).catch(() => {})} />} />
            ))}
          </Group>
        </View>
      ))}
      <Label>Sensitive</Label>
      <Group><Row icon="eyeoff" title="Private types" sub="Always shown as “TwoGether” with no detail" right={<Icon name="lock" size={16} color="muted" />} /></Group>
    </ScrollView>
  );
}
