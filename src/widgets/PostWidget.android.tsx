import { Column, Image, Text } from '@expo/ui/jetpack-compose';
import { createWidget } from 'expo-widgets';

import type { PostProps } from '@/lib/postWidget';

// Android twin of PostWidget.tsx. `openURL` is read by the Android widget renderer; @expo/ui has no helper for it.
const Post = (p: PostProps) => {
  'widget';
  return (
    <Column modifiers={[{ $type: 'fillMaxSize' }, ...(p.url ? [{ $type: 'openURL', url: p.url }] : [])]}>
      {p.image ? <Image source={{ uri: p.image }} contentScale="fit" modifiers={[{ $type: 'fillMaxWidth' }, { $type: 'height', height: 110 }]} /> : null}
      {p.text ? <Text>{p.text}</Text> : null}
      <Text>{p.from}</Text>
    </Column>
  );
};

export default createWidget<PostProps>('PostWidget', Post, { from: 'Nothing from your partner yet' });
