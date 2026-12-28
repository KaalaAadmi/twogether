import { HStack, Image, Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, lineLimit, padding } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { PlatformColor } from 'react-native';

export type DistanceProps = { name: string; distance: string; age: string; place?: string };

// Runs in the widget extension: it must be pure and can only use what is declared inside it. The age is part of the text
// because iOS decides when to refresh a widget, so a stale number has to say that it is stale.
const Distance = (p: DistanceProps, env: WidgetEnvironment) => {
  'widget';
  const bg = containerBackground(PlatformColor('systemBackground'), 'widget');
  if (env.widgetFamily === 'accessoryInline') return <Text>{`${p.distance} · ${p.age}`}</Text>;
  if (env.widgetFamily === 'accessoryCircular') {
    return (
      <VStack modifiers={[bg]}>
        <Image systemName="heart.fill" size={12} />
        <Text modifiers={[font({ size: 14, weight: 'bold' }), lineLimit(1)]}>{p.distance.replace(' ', '')}</Text>
      </VStack>
    );
  }
  if (env.widgetFamily === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" modifiers={[bg]}>
        <HStack spacing={4}>
          <Image systemName="heart.fill" size={11} />
          <Text modifiers={[font({ size: 12 }), lineLimit(1)]}>{p.name}</Text>
        </HStack>
        <Text modifiers={[font({ size: 22, weight: 'bold' }), lineLimit(1)]}>{p.distance}</Text>
        <Text modifiers={[font({ size: 12 }), lineLimit(1)]}>{p.place ? `${p.age} · ${p.place}` : p.age}</Text>
      </VStack>
    );
  }
  return (
    <VStack alignment="leading" spacing={4} modifiers={[bg, padding({ all: 4 })]}>
      <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle('#E2546B'), lineLimit(1)]}>{p.name}</Text>
      <Text modifiers={[font({ size: 30, weight: 'bold' }), lineLimit(1)]}>{p.distance}</Text>
      <Text modifiers={[font({ size: 12 }), lineLimit(2)]}>{p.place ? `${p.age} · ${p.place}` : p.age}</Text>
    </VStack>
  );
};

export default createWidget<DistanceProps>('DistanceWidget', Distance, { name: 'Your partner', distance: '–', age: 'No location yet' });
