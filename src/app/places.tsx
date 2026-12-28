import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { router, Stack } from 'expo-router';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Group, Row } from '@/components/ui';
import { people } from '@/lib/theme';

// Mockup `places`: arrive/leave alerts use these. Only you edit yours.
export default function Places() {
  const places = useQuery(api.places.mine);
  const remove = useMutation(api.places.remove);
  const name = useQuery(api.locations.pair)?.nickname ?? 'Your partner';
  const ask = (p: { _id: (typeof places & {})[number]['_id']; name: string }) =>
    Alert.alert(`Remove ${p.name}?`, undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => remove({ id: p._id }) }]);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" className="bg-bg" contentContainerClassName="px-4 pb-10 pt-2">
      <Stack.Screen options={{ headerRight: () => <Pressable accessibilityRole="button" accessibilityLabel="Add a place" hitSlop={8} onPress={() => router.push('/place/add')}><Icon name="plus" size={22} color={people.him} /></Pressable> }} />
      {places?.length === 0 && <Text className="px-1.5 py-6 text-center text-muted">No places yet. Add one so {name} gets a heads-up when you arrive or leave.</Text>}
      {!!places?.length && (
        <Group>
          {places.map((p) => (
            <Row
              key={p._id}
              icon={p.isHome ? 'home' : 'pin'}
              tint={p.isHome ? '#17784a' : undefined}
              tintBg={p.isHome ? '#DDF1E5' : undefined}
              title={p.name}
              sub={`${p.radiusM} m radius`}
              label={`Remove ${p.name}`}
              onPress={() => ask(p)}
              right={<Icon name="trash" size={18} color="muted" />}
            />
          ))}
        </Group>
      )}
      <View className="px-1.5 pt-3"><Text className="text-[13px] text-muted">{name}’s places are theirs. You’ll see the name when they arrive, never the address.</Text></View>
    </ScrollView>
  );
}
