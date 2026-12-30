import { api } from '@convex/_generated/api';
import { useMutation } from 'convex/react';
import { File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, PanResponder, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { Chips } from '@/components/Chips';
import { msg } from '@/lib/error';
import { pick, prepare, put } from '@/lib/photos';

const KINDS = [['photo', 'Photo'], ['note', 'Note'], ['doodle', 'Doodle']] as const;
type Kind = (typeof KINDS)[number][0];
const INKS = ['#221D24', '#E2546B', '#4A63D9', '#2FA866', '#E3A21A'];
type Stroke = { d: string; color: string };

export default function NewPost() {
  const uploadUrls = useMutation(api.media.uploadUrls);
  const create = useMutation(api.posts.create);
  const [kind, setKind] = useState<Kind>('photo');
  const [photo, setPhoto] = useState<string>();
  const [text, setText] = useState('');
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [ink, setInk] = useState(INKS[0]);
  const [busy, setBusy] = useState(false);
  const [size, setSize] = useState(1);
  const pad = useRef<Svg>(null);
  const inkNow = useRef(ink);
  // Created once; reads the current colour through a ref. Keeps the gesture from being taken over by the scroll view.
  const [drag] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        setStrokes((s) => [...s, { d: `M${x.toFixed(1)} ${y.toFixed(1)}l0.1 0`, color: inkNow.current }]);
      },
      onPanResponderMove: (e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        setStrokes((s) => [...s.slice(0, -1), { ...s[s.length - 1], d: `${s[s.length - 1].d}L${x.toFixed(1)} ${y.toFixed(1)}` }]);
      },
    }),
  );

  // The drawing as a PNG file, so it goes through the same shrink-and-upload path as a photo.
  const drawing = () =>
    new Promise<string>((resolve, reject) => {
      if (!pad.current) return reject(new Error('Draw something first'));
      pad.current.toDataURL((b64) => {
        try {
          const f = new File(Paths.cache, `doodle-${Date.now()}.png`);
          f.writeSync(b64, { encoding: 'base64' }); // `write` is async: the upload could read a half-written file
          resolve(f.uri);
        } catch (e) {
          reject(e);
        }
      }, { width: 800, height: 800 });
    });

  const send = async () => {
    if (kind === 'photo' && !photo) return Alert.alert('Choose a photo first');
    if (kind === 'note' && !text.trim()) return Alert.alert('Write something first');
    if (kind === 'doodle' && !strokes.length) return Alert.alert('Draw something first');
    setBusy(true);
    try {
      if (kind === 'note') await create({ kind, text });
      else {
        const shot = await prepare(kind === 'photo' ? photo! : await drawing());
        const [link] = await uploadUrls({ count: 1 });
        await Promise.all([put(link.url, shot.uri), put(link.thumbUrl, shot.thumb)]);
        await create({ kind, mediaKey: link.key });
      }
      router.back();
    } catch (e) {
      setBusy(false);
      Alert.alert("Couldn't send", msg(e));
    }
  };

  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-4 p-5 pb-10" keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" scrollEnabled={kind !== 'doodle'}>
      <Chips items={KINDS} value={kind} onChange={setKind} />
      {kind === 'photo' && (
        <Pressable accessibilityRole="button" accessibilityLabel={photo ? 'Change photo' : 'Choose a photo'} onPress={() => pick().then((u) => u && setPhoto(u)).catch((e) => Alert.alert("Couldn't add photo", msg(e)))} className="aspect-square items-center justify-center overflow-hidden rounded-2xl bg-soft">
          {photo ? <Image source={photo} style={{ width: '100%', height: '100%' }} contentFit="contain" /> : <Text className="font-semibold text-muted">Choose a photo</Text>}
        </Pressable>
      )}
      {kind === 'note' && (
        <TextInput accessibilityLabel="Note" value={text} onChangeText={setText} maxLength={140} multiline placeholder="A few words for their home screen" placeholderTextColor="#9A8F97" textAlignVertical="top" className="min-h-32 rounded-2xl border border-line bg-surf p-4 text-lg text-ink" />
      )}
      {kind === 'doodle' && (
        <>
          <View {...drag.panHandlers} onLayout={(e) => setSize(e.nativeEvent.layout.width)} accessible accessibilityLabel="Drawing area" className="aspect-square overflow-hidden rounded-2xl border border-line bg-white">
            <View pointerEvents="none">
              <Svg ref={pad} width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                <Rect width={size} height={size} fill="#fff" />
                {strokes.map((s, i) => <Path key={i} d={s.d} stroke={s.color} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
              </Svg>
            </View>
          </View>
          <View className="flex-row items-center gap-2">
            {INKS.map((c) => (
              <Pressable key={c} accessibilityRole="radio" accessibilityLabel={`Ink ${INKS.indexOf(c) + 1}`} accessibilityState={{ selected: ink === c }} onPress={() => { inkNow.current = c; setInk(c); }} className="size-11 rounded-full" style={{ backgroundColor: c, borderWidth: ink === c ? 3 : 0, borderColor: '#9A8F97' }} />
            ))}
            <Pressable accessibilityRole="button" onPress={() => setStrokes((s) => s.slice(0, -1))} className="ml-auto min-h-11 justify-center"><Text className="font-semibold text-accent">Undo</Text></Pressable>
          </View>
        </>
      )}
      <Pressable accessibilityRole="button" disabled={busy} onPress={send} className="min-h-12 items-center justify-center rounded-2xl bg-ink active:scale-[0.98]" style={{ opacity: busy ? 0.5 : 1 }}>
        <Text className="font-bold text-bg">{busy ? 'Sending…' : 'Send to their widget'}</Text>
      </Pressable>
    </ScrollView>
  );
}
