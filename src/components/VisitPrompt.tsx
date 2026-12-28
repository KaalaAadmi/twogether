import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { useMutation, useQuery } from 'convex/react';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';
import { msg } from '@/lib/error';
import { people } from '@/lib/theme';

// Mockup `memory-prompt`: offered once per visit, after 20 minutes together somewhere new. Either of you can answer it.
export function VisitPrompt() {
  const visit = useQuery(api.memories.pendingVisit);
  return visit ? <Sheet key={visit._id} id={visit._id} lat={visit.lat} lng={visit.lng} /> : null;
}

function Sheet({ id, lat, lng }: { id: Id<'togetherSessions'>; lat: number; lng: number }) {
  const save = useMutation(api.memories.saveVisit);
  const dismiss = useMutation(api.memories.dismissVisit);
  const [place, setPlace] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    Location.reverseGeocodeAsync({ latitude: lat, longitude: lng })
      .then(([a]) => live && setPlace(a?.name || a?.street || a?.district || a?.city || undefined))
      .catch(() => {}); // ponytail: offline or no geocoder: the sheet just says "a new place"
    return () => { live = false; };
  }, [lat, lng]);

  const where = place ?? 'a new place';
  const run = (p: Promise<unknown>) => {
    setBusy(true);
    p.catch((e) => { setBusy(false); Alert.alert("Couldn't save", msg(e)); });
  };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={() => run(dismiss({ sessionId: id }))}>
      <Pressable accessibilityLabel="Not now" className="flex-1 bg-black/40" onPress={() => run(dismiss({ sessionId: id }))} />
      <View accessibilityViewIsModal className="items-center rounded-t-[28px] bg-bg px-[18px] pb-9 pt-2.5">
        <View className="mb-4 h-1 w-10 rounded-sm bg-line" />
        <View className="mb-4 size-[110px] items-center justify-center rounded-[30px] bg-her-t"><Icon name="heart" size={40} color={people.her} /></View>
        <Text accessibilityRole="header" className="text-center text-xl font-bold text-ink">You’re both at {where}</Text>
        <Text className="mt-1 text-center text-[13px] text-muted">First time here together. Save this to Memories?</Text>
        <View className="mt-4 w-full flex-row gap-2">
          <View className="flex-1"><Button kind="soft" label="Not now" disabled={busy} onPress={() => run(dismiss({ sessionId: id }))} /></View>
          <View className="flex-1"><Button label="Save" disabled={busy} onPress={() => run(save({ sessionId: id, title: place ?? 'Somewhere new', placeName: place }))} /></View>
        </View>
      </View>
    </Modal>
  );
}
