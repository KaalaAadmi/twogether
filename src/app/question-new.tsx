import { api } from '@convex/_generated/api';
import { useMutation } from 'convex/react';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/ui';
import { msg } from '@/lib/error';

const INPUT = 'min-h-12 rounded-2xl border border-line bg-surf px-4 text-base text-ink';

export default function NewQuestion() {
  const add = useMutation(api.fun.addQuestion);
  const [text, setText] = useState('');
  const [opts, setOpts] = useState(['', '', '', '']);
  const [busy, setBusy] = useState(false);
  const filled = opts.filter((o) => o.trim()).length;

  const submit = () => {
    setBusy(true);
    add({ text, options: opts })
      .then(() => router.back())
      .catch((e) => { setBusy(false); Alert.alert("Couldn't save", msg(e)); });
  };

  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-3 p-5 pb-10" keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
      <Text className="text-sm text-muted">Ask something about yourself. You will both get it as a quiz question.</Text>
      <TextInput accessibilityLabel="Question" className={INPUT} value={text} onChangeText={setText} maxLength={140} placeholder="What’s my go-to comfort meal?" placeholderTextColor="#999" />
      {opts.map((o, i) => (
        <TextInput key={i} accessibilityLabel={`Answer ${i + 1}${i > 1 ? ' (optional)' : ''}`} className={INPUT} value={o} maxLength={60}
          onChangeText={(t) => setOpts((p) => p.map((x, j) => (j === i ? t : x)))} placeholder={`Answer ${i + 1}${i > 1 ? ' (optional)' : ''}`} placeholderTextColor="#999" />
      ))}
      <View className="mt-2"><Button label="Add question" disabled={busy || !text.trim() || filled < 2} onPress={submit} /></View>
    </ScrollView>
  );
}
