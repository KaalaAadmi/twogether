import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Text } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** `const [toast, node] = useToast()`; render `{node}` once in the screen, call `toast('Copied')`. Reduced-motion is honoured by Reanimated. */
export function useToast(ms = 2000): [(msg: string) => void, ReactNode] {
  const [msg, setMsg] = useState<string>();
  const { bottom } = useSafeAreaInsets();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const show = useCallback(
    (m: string) => {
      clearTimeout(timer.current);
      setMsg(m);
      AccessibilityInfo.announceForAccessibility(m);
      timer.current = setTimeout(() => setMsg(undefined), ms);
    },
    [ms],
  );
  const node = msg ? (
    <Animated.View
      key={msg}
      entering={FadeInDown.duration(200)}
      exiting={FadeOutDown.duration(150)}
      pointerEvents="none"
      className="absolute inset-x-0 items-center"
      style={{ bottom: bottom + 24 }}
    >
      <Text className="overflow-hidden rounded-full bg-ink px-5 py-3 font-semibold text-bg">{msg}</Text>
    </Animated.View>
  ) : null;
  return [show, node];
}
