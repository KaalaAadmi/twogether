import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { mmss } from '@convex/rules';

const RATES = [0.75, 1, 1.25];
const SLEEP = [0, 15, 30]; // minutes; 0 = off
const BARS = Array.from({ length: 40 }, (_, i) => 8 + ((i * 7) % 28)); // same shape as the mockup

type Engine = { playing: boolean; pos: number; dur: number; rate: number; toggle: () => void; replay: () => void; pause: () => void; setRate: (r: number) => void };

function useRecorded(url: string, title: string, seconds: number, onDone: () => void): Engine {
  const player = useAudioPlayer(url);
  const st = useAudioPlayerStatus(player);
  const [rate, setRate] = useState(1);
  const done = st.didJustFinish;
  useEffect(() => { if (done) onDone(); }, [done, onDone]);
  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' });
    return () => player.clearLockScreenControls();
  }, [player]);
  const dur = st.duration || seconds;
  const start = () => { player.setActiveForLockScreen(true, { title }); player.play(); }; // Android needs this for playback past ~3 min in the background
  return {
    playing: st.playing, pos: st.currentTime, dur, rate,
    pause: () => player.pause(),
    toggle: () => {
      if (st.playing) return player.pause();
      if (st.didJustFinish || st.currentTime >= dur - 0.5) void player.seekTo(0);
      start();
    },
    replay: () => { void player.seekTo(0); start(); },
    setRate: (r) => { player.setPlaybackRate(r); setRate(r); },
  };
}

// AI stories are read aloud by the phone's own voice, paragraph by paragraph, because Android's TTS can only stop (not pause).
// ponytail: progress moves per paragraph, a speed change takes effect from the current paragraph, and iOS may stop the voice when the screen locks. Pre-render audio on the server if that bites.
function useSpoken(text: string, seconds: number, onDone: () => void): Engine {
  const paras = useMemo(() => text.split(/\n+/).map((p) => p.trim()).filter(Boolean), [text]);
  const before = useMemo(() => {
    const words = paras.map((p) => p.split(/\s+/).length), total = words.reduce((a, b) => a + b, 0) || 1;
    return words.map((_, i) => words.slice(0, i).reduce((a, b) => a + b, 0) / total);
  }, [paras]);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const run = useRef(0);
  useEffect(() => () => { void Speech.stop(); }, []);
  const speak = (from: number, r: number) => {
    const tok = ++run.current;
    void Speech.stop();
    setPlaying(true);
    const go = (n: number) => {
      if (n >= paras.length) { setPlaying(false); setI(0); onDone(); return; }
      setI(n);
      Speech.speak(paras[n], { rate: r, onDone: () => { if (run.current === tok) go(n + 1); }, onError: () => { if (run.current === tok) setPlaying(false); } });
    };
    go(from);
  };
  const pause = () => { run.current++; void Speech.stop(); setPlaying(false); };
  return {
    playing, pos: before[i] * seconds, dur: seconds, rate, pause,
    toggle: () => (playing ? pause() : speak(i, rate)),
    replay: () => speak(0, rate),
    setRate: (r) => { setRate(r); if (playing) speak(i, r); },
  };
}

function Face({ e, title, sub }: { e: Engine; title: string; sub: string }) {
  const [sleep, setSleep] = useState(0);
  const { pause } = e;
  useEffect(() => {
    if (!sleep) return;
    const t = setTimeout(() => { pause(); setSleep(0); }, sleep * 60_000);
    return () => clearTimeout(t);
  }, [sleep, pause]);
  const frac = e.dur ? Math.min(1, e.pos / e.dur) : 0;
  const nextRate = RATES[(RATES.indexOf(e.rate) + 1) % RATES.length];
  const nextSleep = SLEEP[(SLEEP.indexOf(sleep) + 1) % SLEEP.length];
  return (
    <View className="flex-1 px-6">
      <View className="mt-4 items-center">
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="size-[220px] items-center justify-center rounded-[36px]" style={{ backgroundColor: '#8e24aa' }}>
          <Icon name="moon" size={70} color="#fff" />
        </View>
        <Text accessibilityRole="header" className="mt-6 text-center font-serif text-2xl font-semibold text-ink">{title}</Text>
        <Text className="mt-1 text-[13px] text-muted">{sub}</Text>
      </View>
      <View accessible accessibilityRole="progressbar" accessibilityLabel="Story progress" accessibilityValue={{ min: 0, max: 100, now: Math.round(frac * 100) }} className="mt-6 h-11 flex-row items-center gap-1">
        {BARS.map((h, i) => <View key={i} className={`flex-1 rounded-sm ${i < frac * BARS.length ? 'bg-accent' : 'bg-line'}`} style={{ height: h }} />)}
      </View>
      <View className="mt-1 flex-row justify-between"><Text className="text-[13px] text-muted">{mmss(e.pos)}</Text><Text className="text-[13px] text-muted">{mmss(e.dur)}</Text></View>
      <View className="mt-4 flex-row items-center justify-center gap-4">
        <Pressable accessibilityRole="button" accessibilityLabel="Start again" onPress={e.replay} className="size-12 items-center justify-center rounded-full border border-line bg-surf active:opacity-70"><Icon name="refresh" size={20} color="ink" /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={e.playing ? 'Pause' : 'Play'} onPress={e.toggle} className="size-[68px] items-center justify-center rounded-full bg-btn active:opacity-80"><Icon name={e.playing ? 'pause' : 'play'} size={28} color="#fff" /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={sleep ? `Sleep timer ${sleep} minutes. Change` : 'Sleep timer off. Set'} onPress={() => setSleep(nextSleep)} className="size-12 items-center justify-center rounded-full border border-line bg-surf active:opacity-70"><Icon name="moon" size={20} color="ink" /></Pressable>
      </View>
      <View className="mt-4 flex-row items-center justify-center gap-3">
        <Pressable accessibilityRole="button" accessibilityLabel={`Speed ${e.rate} times. Change`} onPress={() => e.setRate(nextRate)} className="h-11 min-w-16 items-center justify-center rounded-full bg-soft px-4 active:opacity-70"><Text className="text-sm font-semibold text-ink">{e.rate}×</Text></Pressable>
        <Text className="text-[13px] text-muted">{sleep ? `Stops in ${sleep} min` : 'Sleep timer off'}</Text>
      </View>
    </View>
  );
}

// `onDone` fires when the story plays to the end (it counts as a read).
export const RecordedPlayer = ({ url, title, seconds, sub, onDone }: { url: string; title: string; seconds: number; sub: string; onDone: () => void }) => <Face e={useRecorded(url, title, seconds, onDone)} title={title} sub={sub} />;
export const SpokenPlayer = ({ text, title, seconds, sub, onDone }: { text: string; title: string; seconds: number; sub: string; onDone: () => void }) => <Face e={useSpoken(text, seconds, onDone)} title={title} sub={sub} />;
