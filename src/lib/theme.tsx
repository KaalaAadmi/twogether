import { Appearance as RNAppearance, useColorScheme } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { VariableContextProvider } from 'nativewind';
import { create } from 'zustand';

export const palette = {
  light: { bg: '#FAF6F1', surf: '#FFFFFF', ink: '#221D24', muted: '#7B7078', line: '#EBE3DC', soft: '#F3ECE5', accent: '#E0558F', btn: '#221D24', btnt: '#FFFFFF', himT: '#E7EBFC', herT: '#FBE4E8' },
  dark: { bg: '#170E19', surf: '#241629', ink: '#F7EBF2', muted: '#A893A3', line: '#38243D', soft: '#2D1B32', accent: '#E0558F', btn: '#E0558F', btnt: '#FFFFFF', himT: '#2A2F5C', herT: '#4A2236' },
  naughty: { bg: '#120810', surf: '#201019', ink: '#FBEAF1', muted: '#B08AA0', line: '#3A1F2D', soft: '#2A1521', accent: '#FF4F93', btn: '#FF4F93', btnt: '#FFFFFF', himT: '#2A2F5C', herT: '#4A1C34' },
};
export const people = { him: '#4A63D9', her: '#E2546B' };
export const status = { fresh: '#2FA866', recent: '#E3A21A', stale: '#A39BA0', alert: '#C73B3B' };

export type AppearanceMode = 'system' | 'light' | 'dark';
const KEY = 'appearance';

function load(): AppearanceMode {
  try {
    const v = SecureStore.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system'; // ponytail: a failed read just means "follow the system"
  }
}

const apply = (m: AppearanceMode) => RNAppearance.setColorScheme(m === 'system' ? 'unspecified' : m);

export const useAppearance = create<{ mode: AppearanceMode; set: (m: AppearanceMode) => void }>((set) => {
  const mode = load();
  apply(mode);
  return {
    mode,
    set: (next) => {
      apply(next);
      try {
        SecureStore.setItem(KEY, next);
      } catch {
        // ponytail: preference still applies for this session if storage fails
      }
      set({ mode: next });
    },
  };
});

export function useTheme() {
  return palette[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

type Palette = (typeof palette)[keyof typeof palette];
const vars = (p: Palette) => ({
  '--color-bg': p.bg, '--color-surf': p.surf, '--color-ink': p.ink,
  '--color-muted': p.muted, '--color-line': p.line, '--color-soft': p.soft, '--color-accent': p.accent,
  '--color-btn': p.btn, '--color-btnt': p.btnt, '--color-him-t': p.himT, '--color-her-t': p.herT,
});

// Wrap a subtree to retheme it. Pass `naughty` for the separate naughty-mode palette, `light` to force light (text on a pastel card), `dark` to force dark (bedtime player).
export function ThemeVars({ naughty, light, dark: forceDark, children }: { naughty?: boolean; light?: boolean; dark?: boolean; children: React.ReactNode }) {
  const system = useColorScheme() === 'dark';
  const dark = forceDark || (system && !light);
  const p = palette[naughty ? 'naughty' : dark ? 'dark' : 'light'];
  return <VariableContextProvider value={vars(p)}>{children}</VariableContextProvider>;
}
