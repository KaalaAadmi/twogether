import { Image, Text, VStack } from '@expo/ui/swift-ui';
import { aspectRatio, containerBackground, font, lineLimit, padding, resizable, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { PlatformColor } from 'react-native';

import type { PostProps } from '@/lib/postWidget';

// iOS. Runs in the widget extension: pure, and only what is declared inside it. PostWidget.android.tsx is the Android twin.
const Post = (p: PostProps, env: WidgetEnvironment) => {
  'widget';
  const bg = [containerBackground(PlatformColor('systemBackground'), 'widget'), ...(p.url ? [widgetURL(p.url)] : [])];
  return (
    <VStack spacing={4} modifiers={[...bg, padding({ all: 2 })]}>
      {p.image ? <Image uiImage={p.image} modifiers={[resizable(), aspectRatio({ contentMode: 'fit' })]} /> : null}
      {p.text ? <Text modifiers={[font({ size: env.widgetFamily === 'systemSmall' ? 15 : 18, weight: 'semibold' }), lineLimit(4)]}>{p.text}</Text> : null}
      <Text modifiers={[font({ size: 12 }), lineLimit(1)]}>{p.from}</Text>
    </VStack>
  );
};

export default createWidget<PostProps>('PostWidget', Post, { from: 'Nothing from your partner yet' });
