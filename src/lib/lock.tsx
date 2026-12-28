import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import * as LocalAuthentication from 'expo-local-authentication';
import * as ScreenCapture from 'expo-screen-capture';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

import { Button, FaceGlyph, Logo } from '@/components/ui';
import { people } from '@/lib/theme';

export type Grace = 0 | 30 | 60;
const GRACE_KEY = 'lockGraceSeconds';

function loadGrace(): Grace {
  try {
    const v = Number(SecureStore.getItem(GRACE_KEY));
    return v === 30 || v === 60 ? v : 0;
  } catch {
    return 0; // ponytail: fail closed, lock immediately
  }
}

export const useLock = create<{
  locked: boolean;
  covered: boolean;
  inside: boolean; // naughty mode; never persisted, always dropped when the app leaves the foreground
  grace: Grace;
  setGrace: (g: Grace) => void;
}>((set) => ({
  locked: true, // locked on cold start
  covered: true,
  inside: false,
  grace: loadGrace(),
  setGrace: (grace) => {
    try {
      SecureStore.setItem(GRACE_KEY, String(grace));
    } catch {
      // ponytail: setting applies this session even if it can't be saved
    }
    set({ grace });
  },
}));

/** Which sensor this phone offers, for the glyph and wording. Face until proven otherwise. */
export function useBiometricKind(): 'face' | 'finger' {
  const [kind, setKind] = useState<'face' | 'finger'>(Platform.OS === 'ios' ? 'face' : 'finger');
  useEffect(() => {
    LocalAuthentication.supportedAuthenticationTypesAsync()
      .then((t) => setKind(t.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION) ? 'face' : 'finger'))
      .catch(() => {});
  }, []);
  return kind;
}

export function LockGate({ children }: { children: React.ReactNode }) {
  const { locked, covered } = useLock();
  const busy = useRef(false);
  const leftAt = useRef(0);
  const kind = useBiometricKind();

  const unlock = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock TwoGether' });
      if (r.success) useLock.setState({ locked: false, covered: false });
    } finally {
      busy.current = false;
    }
  };

  useEffect(() => {
    if (Platform.OS === 'android') ScreenCapture.preventScreenCaptureAsync('twogether');
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'inactive') useLock.setState({ covered: true, inside: false });
      else if (s === 'background') {
        leftAt.current = Date.now();
        useLock.setState({ covered: true, inside: false });
      } else if (s === 'active') {
        const away = (Date.now() - leftAt.current) / 1000;
        if (leftAt.current && away >= useLock.getState().grace) useLock.setState({ locked: true });
        else if (!useLock.getState().locked) useLock.setState({ covered: false });
        leftAt.current = 0;
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (locked && AppState.currentState === 'active') unlock();
  }, [locked, covered]);

  return (
    <View className="flex-1 bg-bg">
      {!locked && children}
      {locked ? (
        // Mockup `lock`: mark, glyph, one line, passcode fallback. The system sheet offers the device passcode itself.
        <View className="absolute inset-0 bg-bg px-4">
          <View className="flex-1 items-center justify-center gap-3.5 pb-[70px]">
            <Logo />
            <View className="mt-6"><FaceGlyph name={kind} /></View>
            <Text accessibilityRole="header" className="mt-4 text-[17px] font-semibold text-ink">TwoGether is locked</Text>
            <Text className="text-[13px] text-muted">{kind === 'face' ? 'Unlock with Face ID' : 'Touch the sensor to unlock'}</Text>
          </View>
          <View className="pb-12"><Button kind="ghost" label={Platform.OS === 'ios' ? 'Use passcode' : 'Use PIN'} onPress={unlock} /></View>
        </View>
      ) : covered && (
        // Mockup `cover`: black, mark only. Nothing from the app is visible in the app switcher.
        <View className="absolute inset-0 items-center justify-center gap-3" style={{ backgroundColor: '#0d0a0e' }}>
          <Svg width={54} height={34} viewBox="0 0 32 20" style={{ mixBlendMode: 'screen' }}>
            <Circle cx={11} cy={10} r={9} fill={people.him} />
            <Circle cx={21} cy={10} r={9} fill={people.her} />
          </Svg>
          <Text className="font-serif text-[26px] font-semibold tracking-tight text-white">TwoGether</Text>
          <Text className="text-[13px]" style={{ color: '#9d909a' }}>Two lives. One together.</Text>
        </View>
      )}
    </View>
  );
}

// Naughty mode gate: biometrics on every entry, even right after the app unlock.
export async function enterNaughty(): Promise<boolean> {
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock' });
  if (r.success) useLock.setState({ inside: true });
  return r.success;
}
