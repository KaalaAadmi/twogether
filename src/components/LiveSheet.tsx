import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';

import { Icon } from '@/components/Icon';
import { Button, Group, Label, Row } from '@/components/ui';
import { msg } from '@/lib/error';

const CHOICES = [
  { key: 'm15', title: '15 minutes' },
  { key: 'm60', title: '1 hour' },
  { key: 'way', title: 'Until I arrive', sub: 'Stops when your arrive alert fires' },
] as const;

/** `live-pick`: how long to share, and (for "until I arrive") where to. */
export function LiveSheet({ visible, name, onClose, onError }: { visible: boolean; name: string; onClose: () => void; onError: (m: string) => void }) {
  const places = useQuery(api.places.mine);
  const start = useMutation(api.live.start);
  const [pick, setPick] = useState<(typeof CHOICES)[number]['key']>('m15');
  const [dest, setDest] = useState<string>();
  const [busy, setBusy] = useState(false);
  const way = pick === 'way';
  const chosen = dest ?? places?.find((p) => p.isHome)?._id ?? places?.[0]?._id;

  const go = async () => {
    setBusy(true);
    try {
      await start(way ? { mode: 'onMyWay', destinationPlaceId: chosen as never } : { mode: 'timed', minutes: pick === 'm15' ? 15 : 60 });
      onClose();
    } catch (e) {
      onError(msg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" className="flex-1 bg-black/40" onPress={onClose} />
      <View className="rounded-t-[28px] bg-bg px-[18px] pb-9 pt-2.5" accessibilityViewIsModal>
        <View className="mb-4 h-1 w-10 self-center rounded-sm bg-line" />
        <Text accessibilityRole="header" className="text-xl font-bold text-ink">Share live location</Text>
        <Text className="mt-1 text-[13px] text-muted">{name} sees you moving in real time. Battery use rises while sharing.</Text>
        <View className="mt-4">
          <Group>
            {CHOICES.map((c) => (
              <Pressable key={c.key} accessibilityRole="radio" accessibilityState={{ selected: pick === c.key }} accessibilityLabel={c.title} onPress={() => setPick(c.key)}>
                <Row title={c.title} sub={'sub' in c ? c.sub : undefined} right={pick === c.key ? <Icon name="check" size={20} color="#2FA866" width={2.6} /> : undefined} />
              </Pressable>
            ))}
          </Group>
        </View>
        {way && (
          <>
            <Label>Destination</Label>
            {places?.length ? (
              <Group>
                {places.map((p) => (
                  <Pressable key={p._id} accessibilityRole="radio" accessibilityState={{ selected: chosen === p._id }} accessibilityLabel={p.name} onPress={() => setDest(p._id)}>
                    <Row icon={p.isHome ? 'home' : 'pin'} title={p.name} right={chosen === p._id ? <Icon name="check" size={18} color="#2FA866" width={2.6} /> : undefined} />
                  </Pressable>
                ))}
              </Group>
            ) : (
              <Text className="text-[13px] text-muted">Save a place first (Settings › Places), then pick it here.</Text>
            )}
          </>
        )}
        <View className="mt-4">
          <Button label={way ? 'Start “On my way”' : 'Start sharing'} icon={<Icon name="nav" size={18} color="bg" />} disabled={busy || (way && !chosen)} onPress={go} />
        </View>
      </View>
    </Modal>
  );
}
