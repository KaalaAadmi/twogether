import { ScrollView, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Group, Label, Row } from '@/components/ui';
import { useBiometricKind, useLock, type Grace } from '@/lib/lock';
import { status } from '@/lib/theme';

const OPTIONS: { v: Grace; title: string; sub?: string }[] = [
  { v: 0, title: 'Immediately', sub: 'Default. Safest for daily use.' },
  { v: 30, title: 'After 30 seconds' },
  { v: 60, title: 'After 1 minute' },
];

// Mockup `lock-set`: a checkmark list. Biometrics are required by the app, so the rows below are information, not switches.
export default function LockSettings() {
  const { grace, setGrace } = useLock();
  const kind = useBiometricKind();
  return (
    <ScrollView className="bg-bg" contentContainerClassName="px-4 pb-10" contentInsetAdjustmentBehavior="automatic">
      <Label>Require unlock</Label>
      <Group>
        {OPTIONS.map((o) => (
          <Row key={o.v} title={o.title} sub={o.sub} onPress={() => setGrace(o.v)} label={`${o.title}${grace === o.v ? ', selected' : ''}`} right={grace === o.v ? <Icon name="check" size={20} color={status.fresh} width={2.6} /> : undefined} />
        ))}
      </Group>
      <Label>Biometrics</Label>
      <Group>
        <Row icon={kind} title={kind === 'face' ? 'Face ID' : 'Fingerprint'} sub="Used to unlock" right={<Icon name="check" size={18} color={status.fresh} width={2.6} />} />
        <Row icon="key" title="Device passcode fallback" sub="Always on" right={<Icon name="lock" size={16} color="muted" />} />
      </Group>
      <View className="px-1.5 pt-3"><Text className="text-[13px] text-muted">Naughty mode asks for biometrics again on every entry, regardless of this setting.</Text></View>
    </ScrollView>
  );
}
