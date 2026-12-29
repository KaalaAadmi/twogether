import { Children, useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, useColorScheme, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { Icon } from '@/components/Icon';
import type { GlyphName } from '@/lib/glyphs';
import { people, status } from '@/lib/theme';

// Mirrors design/styles.css (.btn .banner .grp .rw .lbl .logo .faceglyph) so screens match the mockups.

type Kind = 'primary' | 'sec' | 'soft' | 'ghost' | 'rose' | 'him' | 'danger';
const BG: Record<Kind, string> = { primary: 'bg-btn', sec: 'border border-line bg-surf', soft: 'bg-soft', ghost: '', rose: 'bg-her', him: 'bg-him', danger: 'bg-alert' };
const FG: Record<Kind, string> = { primary: 'text-btnt', sec: 'text-ink', soft: 'text-ink', ghost: 'text-muted', rose: 'text-white', him: 'text-white', danger: 'text-white' };

export function Button({ label, onPress, kind = 'primary', sm, icon, disabled, className = '' }: {
  label: string; onPress?: () => void; kind?: Kind; sm?: boolean; icon?: ReactNode; disabled?: boolean; className?: string;
}) {
  const size = kind === 'ghost' ? 'h-11 w-full' : sm ? 'h-10 rounded-xl px-3.5 self-start' : 'h-[52px] w-full rounded-2xl px-5';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ opacity: disabled ? 0.35 : 1 }}
      className={`flex-row items-center justify-center gap-2 active:scale-[0.97] ${size} ${BG[kind]} ${className}`}
    >
      {icon}
      <Text className={`font-semibold ${sm ? 'text-sm' : 'text-base'} ${FG[kind]}`}>{label}</Text>
    </Pressable>
  );
}

const TONE = {
  warn: { bg: '#FFF1CF', fg: '#7a5200', dbg: '#3a2d12', dfg: '#f0c870', icon: 'warn' },
  info: { bg: '#E7EBFC', fg: '#2c3f9e', dbg: '#2A2F5C', dfg: '#b8c2ff', icon: 'info' },
  bad: { bg: '#FBE0E0', fg: '#8a1f1f', dbg: '#4a1f1f', dfg: '#f2b4b4', icon: 'warn' },
  ok: { bg: '#DDF1E5', fg: '#17623a', dbg: '#17362a', dfg: '#9be0b9', icon: 'check' },
} as const;

export function Banner({ kind, children }: { kind: keyof typeof TONE; children: ReactNode }) {
  const dark = useColorScheme() === 'dark';
  const t = TONE[kind];
  const fg = dark ? t.dfg : t.fg;
  return (
    <View accessibilityRole={kind === 'bad' ? 'alert' : undefined} className="flex-row items-center gap-2.5 rounded-[14px] px-3.5 py-2.5" style={{ backgroundColor: dark ? t.dbg : t.bg }}>
      <Icon name={t.icon} size={18} color={fg} />
      <Text className="flex-1 text-[13px] font-semibold" style={{ color: fg }}>{children}</Text>
    </View>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" className="mb-2 ml-1.5 mt-[18px] text-xs font-bold uppercase tracking-[0.9px] text-muted">{children}</Text>;
}

export function Group({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children);
  return (
    <View className="overflow-hidden rounded-[18px] border border-line bg-surf">
      {rows.map((r, i) => <View key={i} className={i ? 'border-t border-line' : ''}>{r}</View>)}
    </View>
  );
}

export function Row({ icon, tint, tintBg, title, sub, below, right, onPress, danger, label }: {
  icon?: GlyphName; tint?: string; tintBg?: string; title: string; sub?: string; below?: ReactNode; right?: ReactNode; onPress?: () => void; danger?: boolean; label?: string;
}) {
  const body = (
    <View className="min-h-[54px] flex-row items-center gap-3 px-3.5 py-3">
      {icon && (
        <View className="size-8 items-center justify-center rounded-[10px] bg-soft" style={tint ? { backgroundColor: tintBg ?? `${tint}22` } : undefined}>
          <Icon name={icon} size={18} color={tint ?? 'ink'} />
        </View>
      )}
      <View className="min-w-0 flex-1">
        <Text className={`text-[15px] font-semibold ${danger ? 'text-alert' : 'text-ink'}`}>{title}</Text>
        {!!sub && <Text className="text-[12.5px] leading-[16px] text-muted">{sub}</Text>}
        {below}
      </View>
      {right !== undefined && <View className="flex-row items-center gap-1.5">{right}</View>}
    </View>
  );
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={label ?? (sub ? `${title}, ${sub}` : title)} onPress={onPress} className="active:opacity-60">{body}</Pressable> : body;
}

export const Chev = () => <Icon name="chev" size={17} color="muted" />;

/** `.prog`: n of total bars. */
export function Steps({ n, total }: { n: number; total: number }) {
  return (
    <View accessible accessibilityLabel={`Step ${n} of ${total}`} className="flex-row gap-1 pt-1.5">
      {Array.from({ length: total }, (_, i) => <View key={i} className={`h-1 flex-1 rounded-sm ${i < n ? 'bg-ink' : 'bg-line'}`} />)}
    </View>
  );
}

export function Back({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={onPress} className="-ml-2 h-11 flex-row items-center self-start px-1">
      <Icon name="chevl" size={24} color={people.him} width={2.4} />
      <Text className="-ml-0.5 text-base text-him">Back</Text>
    </Pressable>
  );
}

export const H1 = ({ children }: { children: ReactNode }) => <Text accessibilityRole="header" className="font-serif text-[28px] font-semibold leading-[31px] tracking-tight text-ink">{children}</Text>;
export const Sub = ({ children, center }: { children: ReactNode; center?: boolean }) => <Text className={`text-[15px] leading-[21px] text-muted ${center ? 'text-center' : ''}`}>{children}</Text>;

/** `.logo`: the two overlapping circles + wordmark. */
export function Logo({ size = 18, text = 21 }: { size?: number; text?: number }) {
  const blend = useColorScheme() === 'dark' ? 'screen' : 'multiply';
  return (
    <View className="flex-row items-center gap-2">
      <Svg width={size * 1.6} height={size} viewBox="0 0 32 20" style={{ mixBlendMode: blend }}>
        <Circle cx={11} cy={10} r={9} fill={people.him} />
        <Circle cx={21} cy={10} r={9} fill={people.her} />
      </Svg>
      <Text accessibilityRole="header" className="font-serif font-semibold tracking-tight text-ink" style={{ fontSize: text }}>TwoGether</Text>
    </View>
  );
}

/** `.faceglyph`: soft tile with a breathing ring. */
export function FaceGlyph({ name, size = 92, icon = 46 }: { name: GlyphName; size?: number; icon?: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System }), -1, false, undefined, ReduceMotion.System));
  }, [p]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.3 * (1 - p.value), transform: [{ scale: 0.92 + 0.26 * p.value }] }));
  const r = size * 0.33;
  return (
    <View className="items-center justify-center bg-soft" style={{ width: size, height: size, borderRadius: r }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View className="absolute border-2 border-ink" style={[{ inset: -8, borderRadius: r + 8 }, ring]} />
      <Icon name={name} size={icon} color="ink" width={1.6} />
    </View>
  );
}

export function Avatar({ who, size = 40, letter }: { who: 'him' | 'her'; size?: number; letter?: string }) {
  return (
    <View className="items-center justify-center rounded-full border-2 border-surf" style={{ width: size, height: size, backgroundColor: people[who] }}>
      <Text className="font-bold text-white" style={{ fontSize: size * 0.4 }}>{letter ?? (who === 'her' ? 'B' : 'A')}</Text>
    </View>
  );
}

/** Draggable track (`place-add` radius). Adjustable for screen readers. */
export function Slider({ value, min, max, step, onChange, label }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; label: string }) {
  const [w, setW] = useState(1);
  const touch = (e: GestureResponderEvent) => onChange(snap(min + (e.nativeEvent.locationX / w) * (max - min), min, max, step));
  const f = (value - min) / (max - min);
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onResponderGrant={touch}
      onResponderMove={touch}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value, text: `${value} metres` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(snap(value + (e.nativeEvent.actionName === 'increment' ? step : -step), min, max, step))}
      className="h-11 justify-center"
    >
      <View pointerEvents="none" className="h-1.5 rounded-sm bg-line">
        <View className="absolute inset-y-0 left-0 rounded-sm bg-ink" style={{ width: f * w }} />
        <View className="absolute -top-[9px] size-6 rounded-full bg-white" style={{ left: f * w - 12, boxShadow: '0 1px 6px rgba(0,0,0,0.27)' }} />
      </View>
    </View>
  );
}
const snap = (v: number, min: number, max: number, step: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));

/** First-run page: step bar, Back, scrolling body, footer pinned to the bottom (`stepTop` + `.mta`). */
export function FirstRun({ n, onBack, children, footer }: { n?: number; onBack?: () => void; children: ReactNode; footer?: ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-bg">
      <View className="px-4" style={{ paddingTop: top + 2 }}>
        {!!n && <Steps n={n} total={8} />}
        <View className="h-11 justify-center">{onBack && <Back onPress={onBack} />}</View>
      </View>
      <ScrollView className="flex-1" contentContainerClassName="grow px-4 pb-4" keyboardShouldPersistTaps="handled">{children}</ScrollView>
      {footer && <View className="gap-1 px-4" style={{ paddingBottom: Math.max(bottom, 16) + 8 }}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}

/** `.codebox`: six boxes over one hidden input, so the keyboard, paste and autofill all work. */
export function CodeBoxes({ value, onChange, error, label, focused = true }: { value: string; onChange?: (v: string) => void; error?: boolean; label: string; focused?: boolean }) {
  const chars = [...value];
  return (
    <View className="relative flex-row justify-center gap-2">
      {Array.from({ length: 6 }, (_, i) => (
        <View
          key={i}
          className={`h-[60px] w-[46px] items-center justify-center rounded-[14px] border-[1.5px] bg-surf ${error ? 'border-alert' : onChange && focused && i === Math.min(chars.length, 5) ? 'border-ink' : 'border-line'}`}
        >
          <Text className="font-mono text-[28px] font-semibold text-ink">{chars[i] ?? ''}</Text>
        </View>
      ))}
      {onChange ? (
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={(t) => onChange(t.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          maxLength={6}
          autoCapitalize="characters"
          autoCorrect={false}
          autoFocus
          caretHidden
          className="absolute inset-0 opacity-0"
        />
      ) : null}
    </View>
  );
}

/** `.fr`: freshness dot + label. Only the fresh dot pulses (reduced-motion aware). */
export function Fresh({ f, text }: { f: 'fresh' | 'recent' | 'stale'; text: string }) {
  const p = useSharedValue(1);
  useEffect(() => {
    if (f === 'fresh') p.set(withRepeat(withTiming(0.35, { duration: 1200, reduceMotion: ReduceMotion.System }), -1, true, undefined, ReduceMotion.System));
  }, [f, p]);
  const dot = useAnimatedStyle(() => ({ opacity: f === 'fresh' ? p.value : 1 }));
  const color = f === 'fresh' ? status.fresh : f === 'recent' ? status.recent : status.stale;
  return (
    <View accessible accessibilityLabel={text} className="flex-row items-center gap-1.5">
      <Animated.View className="size-2 rounded-full" style={[{ backgroundColor: color }, dot]} />
      <Text className={`text-[13px] font-semibold ${f === 'stale' ? 'text-muted' : f === 'fresh' ? 'text-fresh' : 'text-recent'}`}>{text}</Text>
    </View>
  );
}

/** Home `.hero` mini-map: decorative roads, her pin, my dot, dashed line. Positions are relative, not to scale. */
export function MiniMap({ her, me }: { her: { lat: number; lng: number }; me: { lat: number; lng: number } | null }) {
  const dark = useColorScheme() === 'dark';
  const bg = dark ? '#2A1D2E' : '#EFEBE3';
  const road = dark ? '#3D2B43' : '#fff';
  const place = (o: { lat: number; lng: number }) => {
    const dx = me ? o.lng - (her.lng + me.lng) / 2 : 0;
    const dy = me ? o.lat - (her.lat + me.lat) / 2 : 0;
    const span = me ? Math.max(Math.abs(her.lng - me.lng), Math.abs(her.lat - me.lat) * 3, 1e-6) : 1;
    return { x: 150 + (dx / span) * 190, y: 48 - ((dy * 3) / span) * 60 };
  };
  const a = place(her);
  const b = me ? place(me) : null;
  return (
    <View accessible={false} className="h-24 overflow-hidden rounded-2xl" style={{ backgroundColor: bg }}>
      <Svg viewBox="0 0 300 96" width="100%" height={96} preserveAspectRatio="xMidYMid slice">
        <Path d="M-10 70 C80 40 160 80 310 30" stroke={road} strokeWidth={10} fill="none" />
        <Path d="M110 -5 L130 100" stroke={road} strokeWidth={7} fill="none" />
        {b && <Path d={`M${b.x} ${b.y} L${a.x} ${a.y}`} stroke={people.him} strokeWidth={2} strokeDasharray="3 5" fill="none" />}
        <Circle cx={a.x} cy={a.y} r={28} fill={`${people.her}22`} />
        <Circle cx={a.x} cy={a.y} r={10} fill={people.her} stroke="#fff" strokeWidth={3} />
        {b && <Circle cx={b.x} cy={b.y} r={8} fill={people.him} stroke="#fff" strokeWidth={3} />}
      </Svg>
    </View>
  );
}

/** `.card`: 22 px radius surface. */
export function Card({ children, onPress, label, className = '' }: { children: ReactNode; onPress?: () => void; label?: string; className?: string }) {
  const c = `rounded-[22px] border border-line bg-surf p-4 ${className}`;
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className={`${c} active:opacity-80`}>{children}</Pressable> : <View className={c}>{children}</View>;
}

export const Cap = ({ children }: { children: ReactNode }) => <Text className="text-[11px] font-bold uppercase tracking-[0.9px] text-muted">{children}</Text>;
