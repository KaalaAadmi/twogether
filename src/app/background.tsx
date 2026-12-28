import { ScrollView } from 'react-native';

import { BackgroundHealth } from '@/components/BackgroundHealth';

export default function Background() {
  return (
    <ScrollView className="bg-bg" contentContainerClassName="p-5 pb-16" contentInsetAdjustmentBehavior="automatic">
      <BackgroundHealth />
    </ScrollView>
  );
}
