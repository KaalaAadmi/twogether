import { HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { font, foregroundStyle, lineLimit, padding, tint } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity } from 'expo-widgets';

/** distanceM is metres; etaMin is whole minutes (0 = arrived, null = not known yet); progress is 0..1 of the way there. */
export type LiveProps = { name: string; distanceM: number; etaMin: number | null; dest: string; progress: number };

// Runs in the widget extension: pure, and everything it uses is declared inside it.
const LiveShare = (p: LiveProps) => {
  'widget';
  const her = '#E2546B';
  const km = p.distanceM < 1000 ? `${Math.round(p.distanceM / 10) * 10} m` : `${(p.distanceM / 1000).toFixed(p.distanceM < 10000 ? 1 : 0)} km`;
  const done = p.etaMin === 0;
  const eta = done ? 'Arrived' : p.etaMin === null ? 'On the way' : `about ${p.etaMin} min`;
  const title = done ? `${p.name} has arrived` : `${p.name} is on the way`;
  return {
    banner: (
      <VStack alignment="leading" spacing={8} modifiers={[padding({ all: 16 })]}>
        <HStack spacing={6}>
          <Image systemName="location.north.fill" color={her} size={14} />
          <Text modifiers={[font({ size: 14, weight: 'bold' }), lineLimit(1)]}>{title}</Text>
        </HStack>
        <HStack>
          <Text modifiers={[font({ size: 34, weight: 'bold' }), lineLimit(1)]}>{done ? p.dest : km}</Text>
          <Spacer />
          <Text modifiers={[font({ size: 14 }), lineLimit(1)]}>{eta}</Text>
        </HStack>
        <ProgressView value={done ? 1 : p.progress} modifiers={[tint(her)]} />
        {p.dest ? <Text modifiers={[font({ size: 12 }), foregroundStyle('#8E8E93'), lineLimit(1)]}>{`to ${p.dest}`}</Text> : <Text>{''}</Text>}
      </VStack>
    ),
    compactLeading: <Image systemName="location.north.fill" color={her} size={14} />,
    compactTrailing: <Text modifiers={[font({ size: 13, weight: 'bold' }), lineLimit(1)]}>{done ? 'Here' : km}</Text>,
    minimal: <Image systemName="location.north.fill" color={her} size={14} />,
    expandedLeading: (
      <VStack alignment="leading" modifiers={[padding({ all: 8 })]}>
        <Image systemName="location.north.fill" color={her} size={18} />
        <Text modifiers={[font({ size: 13, weight: 'bold' }), lineLimit(1)]}>{p.name}</Text>
      </VStack>
    ),
    expandedTrailing: (
      <VStack alignment="trailing" modifiers={[padding({ all: 8 })]}>
        <Text modifiers={[font({ size: 13, weight: 'bold' }), lineLimit(1)]}>{done ? 'Arrived' : p.etaMin === null ? '' : `${p.etaMin} min`}</Text>
      </VStack>
    ),
    expandedBottom: (
      <VStack alignment="leading" spacing={6} modifiers={[padding({ all: 8 })]}>
        <Text modifiers={[font({ size: 30, weight: 'bold' }), lineLimit(1)]}>{done ? p.dest : `${km} to ${p.dest || 'go'}`}</Text>
        <ProgressView value={done ? 1 : p.progress} modifiers={[tint(her)]} />
      </VStack>
    ),
  };
};

export default createLiveActivity<LiveProps>('LiveShare', LiveShare);
