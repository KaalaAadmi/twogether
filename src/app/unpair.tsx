import { api } from '@convex/_generated/api';
import { useMutation } from 'convex/react';

import { stopSharing } from '@/lib/teardown';
import { clearWidget } from '@/lib/widget';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Banner, Button, Card, Label } from '@/components/ui';
import { msg } from '@/lib/error';

// Typed confirmation. On success `users.me` loses the member row and the router falls back to /pair.
export default function Unpair() {
  const unpair = useMutation(api.pairing.unpair);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = typed.trim().toUpperCase() === 'UNPAIR';
  const go = async () => {
    setBusy(true);
    try { await unpair(); await stopSharing(); await clearWidget(); } catch (e) { setBusy(false); Alert.alert("Couldn't unpair", msg(e)); }
  };
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-bg">
      <ScrollView contentContainerClassName="px-4 pb-6 pt-2" keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
        <Banner kind="bad">This ends the pairing for both of you.</Banner>
        <Card className="mt-4 gap-3">
          <View className="flex-row items-center gap-3"><Icon name="cloud" size={18} color="ink" /><Text className="flex-1 text-sm text-ink">Shared data is archived, not deleted.</Text></View>
          <View className="flex-row items-center gap-3"><Icon name="trash" size={18} color="#C73B3B" /><Text className="flex-1 text-sm text-ink"><Text className="font-bold">Naughty-mode data is deleted immediately</Text> and can’t be restored.</Text></View>
          <View className="flex-row items-center gap-3"><Icon name="pin" size={18} color="ink" /><Text className="flex-1 text-sm text-ink">Location sharing stops on both phones.</Text></View>
        </Card>
        <Label>Type UNPAIR to confirm</Label>
        <TextInput
          accessibilityLabel="Type UNPAIR to confirm" value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false}
          className="h-[52px] rounded-2xl border-[1.5px] border-ink bg-surf px-4 text-base text-ink"
        />
      </ScrollView>
      <View className="px-4 pb-8"><Button kind="danger" label={busy ? 'Unpairing…' : 'Unpair'} disabled={!ok || busy} onPress={go} /></View>
    </KeyboardAvoidingView>
  );
}
