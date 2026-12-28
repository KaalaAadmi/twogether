import { api } from '@convex/_generated/api';
import { MAX_RECORD_S, mmss } from '@convex/rules';
import { useMutation } from 'convex/react';
import { requestRecordingPermissionsAsync, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';
import { msg } from '@/lib/error';
import { put } from '@/lib/photos';

export default function RecordStory() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const st = useAudioRecorderState(recorder);
  const getLink = useMutation(api.media.audioUploadUrl);
  const create = useMutation(api.stories.create);
  const [title, setTitle] = useState('');
  const [take, setTake] = useState<{ uri: string; seconds: number }>();
  const [busy, setBusy] = useState(false);

  const start = async () => {
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Microphone is off', 'Allow the microphone in Settings to record a story.', [{ text: 'Not now', style: 'cancel' }, { text: 'Open Settings', onPress: () => void Linking.openSettings() }]);
        return;
      }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      setTake(undefined);
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: MAX_RECORD_S });
    } catch (e) { Alert.alert("Couldn't record", msg(e)); }
  };
  const stop = async () => {
    const seconds = st.durationMillis / 1000;
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      if (recorder.uri) setTake({ uri: recorder.uri, seconds });
    } catch (e) { Alert.alert("Couldn't save the recording", msg(e)); }
  };
  // ponytail: no preview before saving; it lands in the library, where you can play it and delete it. Add a preview if re-takes get common.
  const save = () => {
    if (!take) return;
    setBusy(true);
    getLink()
      .then(async ({ key, url }) => { await put(url, take.uri); await create({ title, seconds: take.seconds, audioKey: key }); })
      .then(() => router.back())
      .catch((e) => { setBusy(false); Alert.alert("Couldn't save", msg(e)); });
  };

  return (
    <ScrollView className="bg-bg" keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="gap-4 px-4 pb-10 pt-2">
      <TextInput accessibilityLabel="Title" className="min-h-12 rounded-2xl border border-line bg-surf px-4 text-base text-ink" value={title} onChangeText={setTitle} maxLength={80} placeholder="Story title" placeholderTextColor="#9A8F97" />
      <View className="items-center gap-3 py-8">
        <Text accessibilityLiveRegion="polite" className="font-serif text-[44px] font-semibold text-ink">{mmss(st.isRecording ? st.durationMillis / 1000 : (take?.seconds ?? 0))}</Text>
        <Pressable
          accessibilityRole="button" accessibilityLabel={st.isRecording ? 'Stop recording' : take ? 'Record again' : 'Start recording'}
          onPress={() => void (st.isRecording ? stop() : start())} disabled={busy}
          className="size-[84px] items-center justify-center rounded-full active:opacity-80" style={{ backgroundColor: st.isRecording ? '#C73B3B' : '#E2546B', opacity: busy ? 0.35 : 1 }}
        >
          <Icon name={st.isRecording ? 'stop' : 'mic'} size={34} color="#fff" />
        </Pressable>
        <Text className="text-[13px] text-muted">{st.isRecording ? 'Recording… tap to stop' : take ? 'Tap to record it again' : 'Tap to start'}</Text>
      </View>
      <Button label={busy ? 'Saving…' : 'Save story'} disabled={!take || !title.trim() || busy || st.isRecording} onPress={save} />
    </ScrollView>
  );
}
