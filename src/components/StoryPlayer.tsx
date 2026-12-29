import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { mmss } from '@convex/rules';

const RATES = [0.75, 1, 1.25];
const SLEEP = [0, 15, 30]; // minutes; 0 = off

/** A compact play bar for one recording, so the story text stays on screen. Keeps playing in the background. */
export function StoryPlayer({ url, title, label, seconds }: { url: string; title: string; label: string; seconds: number }) {
  const [src] = useState(url); // the link is re-signed hourly; keep the first one so playback never reloads mid-story
  const player = useAudioPlayer(src);
  const st = useAudioPlayerStatus(player);
  const [rate, setRate] = useState(1);
  const [sleep, setSleep] = useState(0);
  const pause = useCallback(() => player.pause(), [player]);
  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' });
    return () => player.clearLockScreenControls();
  }, [player]);
  // Opening the recorder on top of this screen must not leave a story playing into the microphone.
  useFocusEffect(useCallback(() => () => {
    try { pause(); } catch { /* already released */ }
  }, [pause]));
  useEffect(() => {
    if (!sleep) return;
    const t = setTimeout(() => { pause(); setSleep(0); }, sleep * 60_000);
    return () => clearTimeout(t);
  }, [sleep, pause]);

  const dur = st.duration || seconds;
  const toggle = () => {
    if (st.playing) return pause();
    if (st.didJustFinish || st.currentTime >= dur - 0.5) void player.seekTo(0);
    player.setActiveForLockScreen(true, { title }); // Android needs this for playback past ~3 min in the background
    player.play();
  };
  const nextRate = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
  const nextSleep = SLEEP[(SLEEP.indexOf(sleep) + 1) % SLEEP.length];
  return (
    <View className="gap-2 rounded-[22px] bg-soft p-3">
      <View className="flex-row items-center gap-3">
        <Pressable accessibilityRole="button" accessibilityLabel={st.playing ? 'Pause' : 'Play'} onPress={toggle} className="size-[52px] items-center justify-center rounded-full bg-btn active:opacity-80"><Icon name={st.playing ? 'pause' : 'play'} size={22} color="#fff" /></Pressable>
        <View className="min-w-0 flex-1">
          <Text className="text-[13px] font-semibold text-ink">{label}</Text>
          <Text className="text-[12.5px] text-muted">{mmss(st.currentTime)} of {mmss(dur)}{sleep ? ` · stops in ${sleep} min` : ''}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Speed ${rate} times. Change`} onPress={() => { player.setPlaybackRate(nextRate); setRate(nextRate); }} className="h-11 min-w-12 items-center justify-center rounded-full border border-line px-2 active:opacity-70"><Text className="text-[13px] font-semibold text-ink">{rate}×</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={sleep ? `Sleep timer ${sleep} minutes. Change` : 'Sleep timer off. Set'} onPress={() => setSleep(nextSleep)} className="size-11 items-center justify-center rounded-full border border-line active:opacity-70"><Icon name="moon" size={18} color={sleep ? 'accent' : 'ink'} /></Pressable>
      </View>
      <View accessible accessibilityRole="progressbar" accessibilityLabel="Recording progress" accessibilityValue={{ min: 0, max: 100, now: dur ? Math.round((st.currentTime / dur) * 100) : 0 }} className="h-1 overflow-hidden rounded-full bg-line">
        <View className="h-1 bg-accent" style={{ width: `${dur ? Math.min(100, (st.currentTime / dur) * 100) : 0}%` }} />
      </View>
    </View>
  );
}
