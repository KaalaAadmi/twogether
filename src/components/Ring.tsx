import Svg, { Circle } from 'react-native-svg';
import { Text, View } from 'react-native';

import { useTheme } from '@/lib/theme';

// Progress ring, 0..1. The label is read aloud by screen readers; the drawing is decorative.
export function Ring({ p, size = 64, color, label }: { p: number; size?: number; color: string; label?: string }) {
  const t = useTheme();
  const w = Math.max(5, size / 9);
  const r = (size - w) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={`${Math.round(p * 100)} percent`} accessibilityValue={{ min: 0, max: 100, now: Math.round(p * 100) }} style={{ width: size, height: size }}>
      <Svg width={size} height={size} rotation={-90}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={t.soft} strokeWidth={w} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={w} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p)} />
      </Svg>
      {label ? <Text className="absolute inset-0 text-center font-bold text-ink" style={{ lineHeight: size, fontSize: size / 4 }}>{label}</Text> : null}
    </View>
  );
}
