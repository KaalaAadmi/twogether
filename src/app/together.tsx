import { router, type Href } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import type { GlyphName } from '@/lib/glyphs';
import { people } from '@/lib/theme';

const CARDS: { icon: GlyphName; title: string; sub: string; to: Href; color: string }[] = [
  { icon: 'heart', title: 'Memories', sub: 'Timeline & map', to: '/memories', color: people.her },
  { icon: 'flag', title: 'Challenges', sub: 'PG deck, no streaks', to: '/challenges', color: '#E3A21A' },
  { icon: 'quest', title: 'Quizzes', sub: 'Answer, then compare', to: '/quiz', color: people.him },
  { icon: 'moon', title: 'Bedtime stories', sub: '30 to read, and record for each other', to: '/stories', color: '#8e24aa' },
];

export default function Together() {
  return (
    <ScrollView className="bg-bg" contentInsetAdjustmentBehavior="automatic" contentContainerClassName="px-4 pb-10">
      <View className="mt-2 flex-row flex-wrap gap-2.5">
        {CARDS.map((c) => (
          <Pressable key={c.title} accessibilityRole="button" accessibilityLabel={`${c.title}, ${c.sub}`} onPress={() => router.push(c.to)}
            className="min-h-[130px] w-[48.5%] gap-1 rounded-[22px] border border-line bg-surf p-4 active:opacity-80">
            <View className="mb-2 size-[42px] items-center justify-center rounded-[13px]" style={{ backgroundColor: `${c.color}22` }}>
              <Icon name={c.icon} size={21} color={c.color} />
            </View>
            <Text className="text-[15px] font-bold text-ink">{c.title}</Text>
            <Text className="text-[12.5px] leading-[16px] text-muted">{c.sub}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}
