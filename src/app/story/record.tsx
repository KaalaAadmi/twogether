import { api } from '@convex/_generated/api';
import { MAX_RECORD_S, mmss } from '@convex/rules';
import { useMutation, useQuery } from 'convex/react';
import { requestRecordingPermissionsAsync, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { StoryPlayer } from '@/components/StoryPlayer';
import { Button } from '@/components/ui';
import { msg } from '@/lib/error';
import { put } from '@/lib/photos';

export default function RecordStory() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useQuery(api.stories.get, { id });
  const getLink = useMutation(api.media.audioUploadUrl);
  const saveRecording = useMutation(api.stories.saveRecording);
  const [take, setTake] = useState<{ uri: string; ms: number }>();
  const [busy, setBusy] = useState(false);
  const length = useRef(0);
  // Fires when the recording stops by itself at the length limit; the stop button sets the take below.
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY, (status) => {
    if (status.isFinished && status.url) setTake((t) => t ?? { uri: status.url!, ms: length.current });
  });
  const st = useAudioRecorderState(recorder);
  const { bottom } = useSafeAreaInsets();
  useKeepAwake(); // reading aloud touches nothing, and a sleeping screen would stop the recording
  useEffect(() => {
    if (st.isRecording) length.current = st.durationMillis;
  }, [st.isRecording, st.durationMillis]);
  useEffect(() => () => void setAudioModeAsync({ allowsRecording: false }), []); // left mid-recording: give the speaker back

  const start = async () => {
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Microphone is off', 'Allow the microphone in Settings to record a story.', [{ text: 'Not now', style: 'cancel' }, { text: 'Open Settings', onPress: () => void Linking.openSettings() }]);
        return;
      }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      setTake(undefined);
      length.current = 0;
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: MAX_RECORD_S });
    } catch (e) { Alert.alert("Couldn't record", msg(e)); }
  };
  const stop = async () => {
    const ms = st.durationMillis;
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      if (recorder.uri) setTake({ uri: recorder.uri, ms });
    } catch (e) { Alert.alert("Couldn't save the recording", msg(e)); }
  };
  const upload = () => {
    if (!take) return;
    setBusy(true);
    getLink()
      .then(async ({ key, url }) => { await put(url, take.uri); await saveRecording({ story: id, audioKey: key, durationMs: take.ms }); })
      .then(() => router.back())
      .catch((e) => { setBusy(false); Alert.alert("Couldn't save", msg(e)); });
  };
  const save = () => {
    if (!s?.recordings.some((r) => r.mine)) return upload();
    Alert.alert('Replace your recording?', 'You already recorded this story. The old recording is deleted.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Replace', style: 'destructive', onPress: upload },
    ]);
  };

  if (!s) return null;
  return (
    <View className="flex-1 bg-bg">
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerClassName="w-full max-w-[560px] self-center px-6 pb-6 pt-3">
        <Text accessibilityRole="header" className="mb-4 font-serif text-[24px] font-semibold text-ink">{s.title}</Text>
        {s.text?.split(/\n+/).map((p, i) => <Text key={i} className="mb-4 font-serif text-[19px] leading-[31px] text-ink">{p}</Text>)}
      </ScrollView>
      <View className="gap-3 border-t border-line px-4 pt-3" style={{ paddingBottom: bottom + 8 }}>
        {take && !st.isRecording && <StoryPlayer key={take.uri} url={take.uri} title={s.title} label="Your take" seconds={take.ms / 1000} />}
        <View className="flex-row items-center gap-4">
          <Pressable
            accessibilityRole="button" accessibilityLabel={st.isRecording ? 'Stop recording' : take ? 'Record again' : 'Start recording'}
            onPress={() => void (st.isRecording ? stop() : start())} disabled={busy}
            className="size-[68px] items-center justify-center rounded-full active:opacity-80" style={{ backgroundColor: st.isRecording ? '#C73B3B' : '#E2546B', opacity: busy ? 0.35 : 1 }}
          >
            <Icon name={st.isRecording ? 'stop' : 'mic'} size={30} color="#fff" />
          </Pressable>
          <Text accessibilityLiveRegion="polite" className="flex-1 text-[13px] text-muted">{st.isRecording ? `Recording ${mmss(st.durationMillis / 1000)} · tap to stop` : take ? 'Listen back, or tap to record again' : 'Tap and read the story aloud'}</Text>
        </View>
        {take && !st.isRecording && <Button label={busy ? 'Saving…' : 'Save recording'} disabled={busy} onPress={save} />}
      </View>
    </View>
  );
}
