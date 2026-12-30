import { Column, Image, Text } from '@expo/ui/jetpack-compose';
import { fillMaxSize, fillMaxWidth, height, openURL } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

import type { PostProps } from '@/lib/postWidget';

// Android twin of PostWidget.tsx.
const Post = (p: PostProps) => {
  'widget';
  return (
    <Column modifiers={[fillMaxSize(), ...(p.url ? [openURL(p.url)] : [])]}>
      {p.image ? <Image source={{ uri: p.image }} contentScale="fit" modifiers={[fillMaxWidth(), height(110)]} /> : null}
      {p.text ? <Text>{p.text}</Text> : null}
      <Text>{p.from}</Text>
    </Column>
  );
};

export default createWidget<PostProps>('PostWidget', Post, { from: 'Nothing from your partner yet' });
