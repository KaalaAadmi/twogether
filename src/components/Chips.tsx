import { Pressable, ScrollView, Text } from 'react-native';

/** Filter chips shared by Lists and Moments (mockup `.chip`: 34 px high, ink when selected). */
export function Chips<T extends string>({ items, value, onChange }: { items: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" accessibilityRole="radiogroup">
      {items.map(([k, label]) => (
        <Pressable
          key={k}
          accessibilityRole="radio"
          accessibilityState={{ selected: k === value }}
          onPress={() => onChange(k)}
          className={`h-[34px] justify-center rounded-full border px-3.5 ${k === value ? 'border-ink bg-ink' : 'border-line bg-surf'}`}
        >
          <Text className={`text-[13.5px] font-semibold ${k === value ? 'text-bg' : 'text-ink'}`}>{label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
