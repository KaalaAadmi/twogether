import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';
import { useImage } from 'expo-image';
import * as Location from 'expo-location';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chips } from '@/components/Chips';
import { Icon } from '@/components/Icon';
import { Banner, Button, Label, Slider } from '@/components/ui';
import { msg } from '@/lib/error';
import { people } from '@/lib/theme';

const KINDS = ['Home', 'Work', 'Gym', 'Other'] as const;
const MIN = 150; // same floor as convex/places.ts
const MAX = 1000;
const STEP = 10; // slider snaps to 10 m
type LatLng = { latitude: number; longitude: number };

const pin = `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="14" fill="${people.him}" stroke="#fff" stroke-width="4"/></svg>`)}`;
const ui = { compassEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false };

export default function PlaceAdd() {
  const { top, bottom } = useSafeAreaInsets();
  const places = useQuery(api.places.mine);
  const pair = useQuery(api.locations.pair);
  const save = useMutation(api.places.save);
  const icon = useImage(pin, { maxWidth: 40, maxHeight: 40 });
  const apple = useRef<AppleMaps.MapView>(null);
  const google = useRef<GoogleMaps.MapView>(null);

  // First run opens this with the row the user tapped (Home, Work or Gym).
  const { kind: want } = useLocalSearchParams<{ kind?: string }>();
  const first = KINDS.find((k) => k === want) ?? 'Work';
  const [kind, setKind] = useState<(typeof KINDS)[number]>(first);
  const [name, setName] = useState<string>(first);
  const [at, setAt] = useState<LatLng | null>(null);
  const [radius, setRadius] = useState(MIN);
  const [find, setFind] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // ponytail: opens on my last upload, or central Dublin if none yet. Search or tap to move.
  const [camera] = useState(() => ({ coordinates: pair?.me ? { latitude: pair.me.lat, longitude: pair.me.lng } : { latitude: 53.3498, longitude: -6.2603 }, zoom: 15 }));
  const hasHome = !!places?.some((p) => p.isHome);
  const kinds = KINDS.filter((k) => k !== 'Home' || !hasHome);
  const isHome = kind === 'Home';

  const pick = (k: (typeof KINDS)[number]) => { setKind(k); setName(k === 'Other' ? '' : k); };
  const fly = (c: LatLng) => {
    const cam = { coordinates: c, zoom: 16 };
    if (Platform.OS === 'ios') apple.current?.setCameraPosition(cam);
    else google.current?.setCameraPosition({ ...cam, duration: 400 });
  };
  const search = async () => {
    Keyboard.dismiss();
    if (!find.trim()) return;
    setErr('');
    try {
      const [hit] = await Location.geocodeAsync(find.trim());
      if (!hit) return setErr('No match. Try a fuller address, or tap the map.');
      const c = { latitude: hit.latitude, longitude: hit.longitude };
      setAt(c);
      fly(c);
    } catch {
      setErr("Couldn't search. Check your connection, or tap the map.");
    }
  };
  const locate = async () => {
    setErr('');
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return setErr('Location is off. Turn it on in Settings to use your position.');
      const last = await Location.getLastKnownPositionAsync({ maxAge: 120_000, requiredAccuracy: 100 });
      const { coords } = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      const c = { latitude: coords.latitude, longitude: coords.longitude };
      setAt(c);
      fly(c);
    } catch {
      setErr("Couldn't get your position. Tap the map instead.");
    }
  };
  const submit = async () => {
    if (!at) return;
    setBusy(true);
    try {
      await save({ name: isHome ? 'Home' : name, lat: at.latitude, lng: at.longitude, radiusM: radius, isHome });
      router.back();
    } catch (e) {
      setErr(msg(e));
      setBusy(false);
    }
  };

  const canSave = !!at && !busy && (isHome || name.trim().length > 0);
  const onMapClick = (e: { coordinates: { latitude?: number; longitude?: number } }) => {
    const { latitude, longitude } = e.coordinates;
    if (latitude !== undefined && longitude !== undefined) setAt({ latitude, longitude });
  };
  const circles = at ? [{ id: 'new', center: at, radius, color: `${people.him}33`, lineColor: people.him, lineWidth: 2 }] : [];

  return (
    <View className="flex-1 bg-bg">
      {Platform.OS === 'ios' ? (
        <AppleMaps.View ref={apple} style={{ flex: 1 }} cameraPosition={camera} uiSettings={ui} properties={{ isMyLocationEnabled: true }} onMapClick={onMapClick} circles={circles}
          annotations={at ? [{ id: 'new', coordinates: at, icon: icon ?? undefined }] : []} />
      ) : (
        <GoogleMaps.View ref={google} style={{ flex: 1 }} cameraPosition={camera} uiSettings={ui} properties={{ isMyLocationEnabled: true }} onMapClick={onMapClick} circles={circles}
          markers={at ? [{ id: 'new', coordinates: at, icon: icon ?? undefined, anchor: { x: 0.5, y: 0.5 } }] : []} />
      )}

      <View className="absolute inset-x-3 flex-row items-center gap-2" style={{ top: top + 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} className="size-11 items-center justify-center rounded-full border border-line bg-surf"><Icon name="x" size={20} color="ink" /></Pressable>
        <View className="h-[52px] flex-1 flex-row items-center gap-2 rounded-[14px] border-[1.5px] border-line bg-surf px-3.5">
        <Icon name="search" size={18} color="muted" />
        <TextInput
          accessibilityLabel="Search address or place"
          value={find}
          onChangeText={setFind}
          onSubmitEditing={search}
          returnKeyType="search"
          placeholder="Search address or place"
          placeholderTextColor="#7B7078"
          className="h-full flex-1 text-base text-ink"
        />
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Use my current location" onPress={locate} className="absolute right-3 size-11 items-center justify-center rounded-full border border-line bg-surf active:scale-95" style={{ top: top + 64 }}>
        <Icon name="nav" size={20} color="ink" />
      </Pressable>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="absolute inset-x-0 bottom-0">
        <View className="rounded-t-[28px] bg-bg px-[18px] pt-2.5" style={{ paddingBottom: Math.max(bottom, 16) + 8 }}>
          <View className="mb-3.5 h-[5px] w-[38px] self-center rounded-[3px] bg-line" />
          <View className="flex-row items-center justify-between gap-3">
            <Text accessibilityRole="header" numberOfLines={1} className="shrink text-[17px] font-bold text-ink">{isHome ? 'Home' : name.trim() || 'New place'}</Text>
            <Chips items={kinds.map((k) => [k, k] as const)} value={kind} onChange={pick} />
          </View>
          {!isHome && (
            <TextInput accessibilityLabel="Place name" value={name} onChangeText={setName} maxLength={40} placeholder="Name" placeholderTextColor="#7B7078" className="mt-3 h-[44px] rounded-[14px] border-[1.5px] border-line bg-surf px-3.5 text-base text-ink" />
          )}
          <View className="mt-3 flex-row items-center justify-between">
            <Label>Radius</Label>
            <Text accessibilityLabel={`Radius ${radius} metres`} className="mt-3 font-mono text-[12px] font-bold text-ink">{radius} m</Text>
          </View>
          <Slider label="Radius" value={radius} min={MIN} max={MAX} step={STEP} onChange={setRadius} />
          <Text className="mt-2 text-[13px] text-muted">{!at ? 'Search above, or tap the map to drop a pin. ' : ''}Min {MIN} m. GPS drifts, so small rings miss arrivals.</Text>
          {!!err && <View className="mt-3"><Banner kind="bad">{err}</Banner></View>}
          <View className="mt-4"><Button label={busy ? 'Saving…' : 'Save place'} onPress={submit} disabled={!canSave} /></View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
