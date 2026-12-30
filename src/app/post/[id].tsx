import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation, useQuery } from 'convex/react';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { msg } from '@/lib/error';

// One widget post: where a tap on the widget lands. Reactions are one tap and tell the sender.
export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const post = useQuery(api.posts.get, { id });
  const react = useMutation(api.posts.react);
  const remove = useMutation(api.posts.remove);
  if (post === undefined) return <View className="flex-1 bg-bg" accessibilityLabel="Loading" />;
  if (post === null) return <Text className="p-5 text-muted">This post is no longer there.</Text>;
  const fail = (e: unknown) => Alert.alert("Couldn't save", msg(e));
  const del = () =>
    Alert.alert('Delete this post?', 'Their widget drops it the next time they open the app.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove({ id: post._id as Id<'widgetPosts'> }).then(() => router.back(), fail) },
    ]);
  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-4 p-5 pb-10" contentInsetAdjustmentBehavior="automatic">
      {post.url && <Image source={post.url} accessibilityLabel={post.kind === 'doodle' ? 'Doodle' : 'Photo'} style={{ width: '100%', aspectRatio: 1, borderRadius: 18 }} contentFit="contain" />}
      {!!post.text && <Text className="font-serif text-2xl text-ink">{post.text}</Text>}
      <Text className="text-xs text-muted">{post.mine ? 'You sent this' : 'Sent to you'} · {new Date(post.createdAt).toLocaleString('en-IE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text>
      <View className="flex-row gap-2">
        {post.reactions.map((r) => (
          <Pressable key={r.emoji} accessibilityRole="button" accessibilityState={{ selected: r.mine }} accessibilityLabel={`React ${r.emoji}`} onPress={() => react({ id: post._id as Id<'widgetPosts'>, emoji: r.emoji }).catch(fail)} className={`min-h-11 min-w-11 flex-row items-center justify-center gap-1 rounded-full px-2 active:scale-95 ${r.mine ? 'bg-ink' : 'bg-soft'}`}>
            <Text className="text-lg">{r.emoji}</Text>
            {r.n > 0 && <Text className={r.mine ? 'text-bg' : 'text-muted'}>{r.n}</Text>}
          </Pressable>
        ))}
      </View>
      {post.mine && <Pressable accessibilityRole="button" onPress={del} className="min-h-11 items-center justify-center rounded-2xl border border-line"><Text className="font-semibold text-alert">Delete</Text></Pressable>}
    </ScrollView>
  );
}
