import { api } from '@convex/_generated/api';
import { useMutation } from 'convex/react';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { CameraModal } from '@/components/CameraModal';
import { msg } from '@/lib/error';
import { pick, prepare, put, type Shot } from '@/lib/photos';

const TYPES = [['outfit', 'Outfit'], ['food', 'Food'], ['general', 'General']] as const;
type Type = (typeof TYPES)[number][0];

export default function NewMoment() {
  const uploadUrls = useMutation(api.media.uploadUrls);
  const create = useMutation(api.moments.create);
  const [type, setType] = useState<Type>('general');
  const [shots, setShots] = useState<Shot[]>([]);
  const [caption, setCaption] = useState('');
  const [place, setPlace] = useState('');
  const [at, setAt] = useState<{ lat: number; lng: number }>();
  const [busy, setBusy] = useState(false);
  const [cam, setCam] = useState(false);
  const max = type === 'outfit' ? 2 : 1;

  // Food: fill the place from where we are. Best effort; the field stays editable.
  useEffect(() => {
    if (type !== 'food' || place) return;
    (async () => {
      if (!(await Location.getForegroundPermissionsAsync()).granted) return;
      const p = await Location.getLastKnownPositionAsync();
      if (!p) return;
      setAt({ lat: p.coords.latitude, lng: p.coords.longitude });
      const [a] = await Location.reverseGeocodeAsync(p.coords);
      setPlace((cur) => cur || a?.name || a?.street || '');
    })().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when switching to Food
  }, [type]);

  const addUri = async (uri: string | null) => {
    if (!uri) return;
    const s = await prepare(uri);
    setShots((x) => [...x, s].slice(0, max));
  };
  const choose1 = () => pick().then(addUri).catch((e) => Alert.alert("Couldn't add photo", msg(e)));
  const switchTo = (t: Type) => { setType(t); setShots((x) => x.slice(0, t === 'outfit' ? 2 : 1)); };

  const send = async () => {
    if (!shots.length) return Alert.alert('Add a photo first');
    setBusy(true);
    try {
      const links = await uploadUrls({ count: shots.length });
      await Promise.all(shots.flatMap((s, i) => [put(links[i].url, s.uri), put(links[i].thumbUrl, s.thumb)]));
      await create({
        type, caption, placeName: place, ...(type === 'food' && at), mediaKeys: links.map((l) => l.key), thumbKeys: links.map((l) => l.thumbKey),
      });
      router.back();
    } catch (e) {
      setBusy(false);
      Alert.alert("Couldn't post", msg(e));
    }
  };

  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-4 p-5 pb-10" keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
      <View className="flex-row rounded-2xl bg-soft p-[3px]" accessibilityRole="radiogroup">
        {TYPES.map(([k, l]) => (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: type === k }} onPress={() => switchTo(k)} className={`min-h-11 flex-1 items-center justify-center rounded-xl ${type === k ? 'bg-surf' : ''}`}>
            <Text className={type === k ? 'font-semibold text-ink' : 'text-muted'}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <View className="flex-row gap-2">
        {shots.map((s) => (
          <Pressable key={s.uri} accessibilityRole="button" accessibilityLabel="Remove photo" onPress={() => setShots((x) => x.filter((y) => y !== s))} className="flex-1">
            <Image source={s.thumb} style={{ height: 210, borderRadius: 16 }} contentFit="cover" />
          </Pressable>
        ))}
      </View>
      {shots.length < max && (
        <View className="flex-row gap-2">
          <Pressable accessibilityRole="button" onPress={() => setCam(true)} className="min-h-12 flex-1 items-center justify-center rounded-2xl bg-ink active:scale-[0.98]"><Text className="font-bold text-bg">Take photo</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={choose1} className="min-h-12 flex-1 items-center justify-center rounded-2xl border border-line bg-surf active:scale-[0.98]"><Text className="font-bold text-ink">Choose</Text></Pressable>
        </View>
      )}
      {type === 'outfit' && <Text className="text-xs text-muted">{shots.length === 2 ? 'This or that: your partner taps the one they prefer.' : 'Add a second photo for “this or that”.'} Sends an urgent push.</Text>}
      {type === 'food' && <TextInput accessibilityLabel="Place" value={place} onChangeText={setPlace} maxLength={80} placeholder="Place" placeholderTextColor="#9A8F97" className="min-h-12 rounded-2xl border border-line bg-surf px-4 text-base text-ink" />}
      <TextInput accessibilityLabel="Caption" value={caption} onChangeText={setCaption} maxLength={280} placeholder={type === 'outfit' ? 'Which one for dinner?' : 'Caption'} placeholderTextColor="#9A8F97" className="min-h-12 rounded-2xl border border-line bg-surf px-4 text-base text-ink" />
      <Pressable accessibilityRole="button" disabled={busy} onPress={send} className="min-h-12 items-center justify-center rounded-2xl bg-accent active:scale-[0.98]" style={{ opacity: busy ? 0.5 : 1 }}>
        <Text className="font-bold text-white">{busy ? 'Posting…' : 'Post'}</Text>
      </Pressable>
      <CameraModal
        visible={cam}
        onClose={() => setCam(false)}
        onShot={(uri) => { setCam(false); addUri(uri).catch((e) => Alert.alert("Couldn't add photo", msg(e))); }}
      />
    </ScrollView>
  );
}
