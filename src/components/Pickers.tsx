import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, Text, View } from 'react-native';

// Native date + time pickers: compact pills on iOS, system dialogs on Android. Both return a full Date, so the other half is kept.
export function Pill({ label, mode, value, onChange, text }: { label: string; mode: 'date' | 'time'; value: number; onChange: (ms: number) => void; text: string }) {
  if (Platform.OS === 'ios') return <DateTimePicker accessibilityLabel={label} mode={mode} display="compact" value={new Date(value)} onValueChange={(_, d) => onChange(d.getTime())} />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${text}`} onPress={() => DateTimePickerAndroid.open({ value: new Date(value), mode, is24Hour: true, onValueChange: (_, d) => onChange(d.getTime()) })} className="min-h-11 justify-center rounded-xl bg-soft px-3 active:scale-95">
      <Text className="font-semibold text-ink">{text}</Text>
    </Pressable>
  );
}

// One row shape for every line in a card, so labels and controls share a centre line.
export function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View className="h-14 flex-row items-center justify-between px-4">
      <Text className="text-base text-ink">{label}</Text>
      <View className="h-11 flex-row items-center justify-center gap-2">{children}</View>
    </View>
  );
}
