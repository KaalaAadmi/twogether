import { useImage } from 'expo-image';
import * as Location from 'expo-location';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@convex/_generated/api';
import { useMutation, useQuery } from 'convex/react';

import { LiveSheet } from '@/components/LiveSheet';
import { useToast } from '@/components/Toast';

import { ageLabel, distanceLabel, freshness, zoomFor } from '@/lib/freshness';
import { useNow } from '@/lib/now';
import { people, status } from '@/lib/theme';
import { Icon } from '@/components/Icon';
import { Avatar, Banner, Button, Fresh } from '@/components/ui';

// Round pin as an SVG data URI (Apple's default annotation is a rectangle). Fresh = her colour; amber dims it; grey greys it.
const pin = (f: 'fresh' | 'recent' | 'stale') =>
  `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><circle cx="24" cy="24" r="20" fill="${f === 'stale' ? status.stale : people.her}" fill-opacity="${f === 'fresh' ? 1 : 0.7}" stroke="#fff" stroke-width="4"/></svg>`)}`;

// MapKit's own compass / pitch / location buttons collided with ours, so they're off. Our buttons replace them (centre on me also resets north).
const ui = { compassEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false };

const ZOOM_NEAR = 16;
type LatLng = { latitude: number; longitude: number };

function FloatBtn({ icon, label, onPress, disabled }: { icon: 'user' | 'pin' | 'nav'; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`size-11 items-center justify-center rounded-full border border-line bg-surf active:scale-95 ${disabled ? 'opacity-50' : ''}`}
    >
      <Icon name={icon} size={20} color="ink" />
    </Pressable>
  );
}

export default function MapTab() {
  const data = useQuery(api.locations.pair);
  return data == null ? <View className="flex-1 bg-bg" accessibilityLabel="Loading map" /> : <MapBody data={data} />;
}

function MapBody({ data }: { data: NonNullable<ReturnType<typeof useQuery<typeof api.locations.pair>>> }) {
  const { top } = useSafeAreaInsets();
  const places = useQuery(api.places.mine);
  const now = useNow();
  const requestRefresh = useMutation(api.refresh.request);
  const [toast, toastNode] = useToast(2600);
  const [asking, setAsking] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [pick, setPick] = useState(false);
  const live = useQuery(api.live.status);
  const stopLive = useMutation(api.live.stop);
  const mine = live?.mine ?? null;
  const theirs = live?.theirs ?? null;

  const p = data.partner ?? null;
  const ageMs = p ? Math.max(0, now - p.recordedAt) : 0;
  const f = freshness(ageMs);
  const icon = useImage(pin(f), { maxWidth: 48, maxHeight: 48 }, [f]);
  const name = data.nickname ?? 'Partner';

  const update = async () => {
    setAsking(true);
    try {
      if ((await requestRefresh()).sent) setSheet(true);
      else toast('Just asked. Try again in a moment');
    } catch {
      toast("Couldn't reach the server. Check your connection");
    } finally {
      setAsking(false);
    }
  };

  // Camera is set once (so live updates don't yank the user's pan/zoom): centred on me, zoomed out just far enough to keep her
  // in view (city when close, country when far, never the whole world). With no fix of mine yet, it falls back to hers, then to this phone.
  const [cameraPosition, setCamera] = useState(() => {
    const c = data.me ?? data.partner;
    if (!c) return undefined;
    const zoom = data.distanceM != null ? Math.min(15, Math.max(4, zoomFor(data.distanceM * 2, c.lat))) : 13;
    return { coordinates: { latitude: c.lat, longitude: c.lng }, zoom };
  });
  useEffect(() => {
    if (cameraPosition) return;
    Location.getLastKnownPositionAsync()
      .then((l) => l && setCamera({ coordinates: { latitude: l.coords.latitude, longitude: l.coords.longitude }, zoom: 13 }))
      .catch(() => {}); // ponytail: no permission / no fix: the map stays at its default
  }, [cameraPosition]);

  const stop = () => stopLive().catch(() => toast("Couldn't stop. Check your connection"));
  const partnerAt = p && { latitude: p.lat, longitude: p.lng };
  const meAt = data.me && { latitude: data.me.lat, longitude: data.me.lng };

  const apple = useRef<AppleMaps.MapView>(null);
  const google = useRef<GoogleMaps.MapView>(null);
  const goTo = (c: LatLng | null) => {
    if (!c) return;
    const cam = { coordinates: c, zoom: ZOOM_NEAR };
    if (Platform.OS === 'ios') apple.current?.setCameraPosition(cam);
    else google.current?.setCameraPosition({ ...cam, duration: 400 });
  };

  // Sonar pulse: only while fresh (design: "one slow pulse ring, only on green"). The native view can't animate an annotation,
  // so a circle is re-drawn ~10x/s, sized from the visible span so it reads at any zoom.
  // ponytail: ~10 fps native redraw while this tab is open and she's fresh; swap for a Skia overlay if it costs battery.
  const [spanM, setSpanM] = useState(2000);
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    if (f !== 'fresh') return;
    const t0 = Date.now();
    const id = setInterval(() => setPhase(((Date.now() - t0) % 1200) / 1200), 66);
    return () => clearInterval(id);
  }, [f]);
  const onCameraMove = (e: { latitudeDelta: number }) => setSpanM(Math.max(50, e.latitudeDelta * 111_000));
  const zones = (places ?? []).map((z): { id: string; center: LatLng; radius: number; color: string; lineColor: string; lineWidth: number } => ({
    id: z._id, center: { latitude: z.lat, longitude: z.lng }, radius: z.radiusM,
    color: `${people.him}22`, lineColor: people.him, lineWidth: 2,
  }));
  if (partnerAt && f === 'fresh') {
    const alpha = Math.round((1 - phase) * 0.4 * 255).toString(16).padStart(2, '0');
    zones.push({ id: 'pulse', center: partnerAt, radius: spanM * (0.03 + 0.07 * phase), color: `${status.fresh}${alpha}`, lineColor: `${status.fresh}00`, lineWidth: 0 });
  }

  // Dashed route from me to where I'm heading, while I'm on my way.
  const dest = mine?.destLat != null && mine.destLng != null ? { latitude: mine.destLat, longitude: mine.destLng } : null;
  const route = meAt && dest ? [{ id: 'route', coordinates: [meAt, dest], color: people.her, width: 4 }] : [];

  return (
    <View className="flex-1 bg-bg">
      {Platform.OS === 'ios' ? (
        <AppleMaps.View
          ref={apple}
          onCameraMove={onCameraMove}
          style={{ flex: 1 }}
          cameraPosition={cameraPosition}
          uiSettings={ui}
          properties={{ isMyLocationEnabled: true }}
          circles={zones}
          polylines={route}
          annotations={partnerAt ? [{ id: 'partner', coordinates: partnerAt, title: ageLabel(ageMs).replace(/^(Updated|Last seen) /, ''), icon: icon ?? undefined, text: [...name][0], textColor: '#fff' }] : []}
        />
      ) : (
        // ponytail: Android needs android.config.googleMaps.apiKey in app.json (Maps SDK for Android) or the map is blank
        <GoogleMaps.View
          ref={google}
          onCameraMove={onCameraMove}
          style={{ flex: 1 }}
          cameraPosition={cameraPosition}
          uiSettings={ui}
          properties={{ isMyLocationEnabled: true }}
          circles={zones}
          polylines={route}
          markers={partnerAt ? [{ id: 'partner', coordinates: partnerAt, title: name, icon: icon ?? undefined, anchor: { x: 0.5, y: 0.5 } }] : []}
        />
      )}

      {mine && (
        <View className="absolute inset-x-3 flex-row items-center gap-2.5 rounded-[14px] bg-her px-3.5 py-2.5" style={{ top: top + 8, right: 68, boxShadow: '0 6px 16px rgba(0,0,0,0.27)' }} accessibilityRole="alert">
          <Icon name="nav" size={18} color="#fff" />
          <Text className="flex-1 text-[13px] font-semibold text-white">{mine.mode === 'onMyWay' ? 'Sharing live · until you arrive' : `Sharing live · ${Math.max(1, Math.ceil(((mine.endsAt ?? now) - now) / 60_000))} min left`}</Text>
        </View>
      )}
      <View className="absolute right-3 gap-2" style={{ top: top + 8 }}>
        <FloatBtn icon="user" label="Settings" onPress={() => router.push('/settings')} />
        <FloatBtn icon="pin" label="Saved places" onPress={() => router.push('/places')} />
        <FloatBtn icon="nav" label="Centre on me" disabled={!meAt} onPress={() => goTo(meAt)} />
      </View>

      <View className="absolute inset-x-3 bottom-3 gap-3 rounded-[26px] bg-surf p-4" style={{ boxShadow: '0 12px 30px -12px rgba(0,0,0,0.4)' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Show ${name} on the map`} disabled={!partnerAt} onPress={() => goTo(partnerAt)} className="flex-row items-center gap-3">
          <Avatar who="her" size={44} letter={[...name][0]} />
          <View className="flex-1">
            <Text className="font-bold text-ink">{name}</Text>
            <Text className="text-[13px] text-muted">
              {!p ? 'No location yet' : [p.placeName ?? (f === 'stale' ? 'Last known position' : null), data.distanceM != null && distanceLabel(data.distanceM)].filter(Boolean).join(' · ') || 'Location shared'}
            </Text>
          </View>
          {p && <Fresh f={f} text={ageLabel(ageMs).replace(/^(Updated|Last seen) /, '').replace(' ago', '')} />}
        </Pressable>
        {mine && (
          <View className="gap-3">
            {mine.mode === 'onMyWay' && (
              <View className="flex-row items-center justify-between">
                <View>
                  <Text className="text-[11px] font-bold uppercase tracking-[0.9px] text-muted">Arriving</Text>
                  <Text className="text-[26px] font-bold text-ink">{mine.etaMin != null ? `${mine.etaMin} min` : '…'}</Text>
                </View>
                <View className="items-center">
                  <Text className="text-xl font-bold text-ink">{mine.distanceM != null ? distanceLabel(mine.distanceM) : '…'}</Text>
                  <Text className="text-[13px] text-muted">to {mine.dest}</Text>
                </View>
              </View>
            )}
            <Button kind="sec" label="Stop sharing" icon={<Icon name="stop" size={18} color="ink" />} onPress={stop} />
          </View>
        )}
        {theirs && <Banner kind="info">{theirs.mode === 'onMyWay' ? `${name} is on the way${theirs.dest ? ` to ${theirs.dest}` : ''}${theirs.etaMin ? ` · about ${theirs.etaMin} min` : ''}` : `${name} is sharing live`}</Banner>}
        {p && f === 'stale' && <Banner kind="warn">{`May be offline. ${name}’s phone hasn’t reported for a while.`}</Banner>}
        <View className="flex-row gap-2">
          <Button
            kind={f === 'stale' ? 'primary' : 'soft'}
            label={f === 'stale' ? 'Ask for a fresh location' : 'Update'}
            icon={<Icon name="refresh" size={18} color={f === 'stale' ? 'bg' : 'ink'} />}
            disabled={asking || !p}
            onPress={update}
            className="flex-1"
          />
          {!mine && <Button label="Share live" icon={<Icon name="nav" size={18} color="bg" />} onPress={() => setPick(true)} className="flex-1" />}
        </View>
      </View>
      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
        <Pressable accessibilityLabel="Close" className="flex-1 bg-black/40" onPress={() => setSheet(false)} />
        <View className="items-center rounded-t-[28px] bg-bg px-[18px] pb-9 pt-2.5" accessibilityViewIsModal>
          <View className="mb-4 h-1 w-10 rounded-sm bg-line" />
          <View className="mb-3.5 size-[92px] items-center justify-center rounded-[30px] bg-soft"><Icon name="refresh" size={38} color="ink" width={1.7} /></View>
          <Text accessibilityRole="header" className="text-xl font-bold text-ink">Asking {name}’s phone…</Text>
          <Text className="mt-2 max-w-[290px] text-center text-[13px] text-muted">{data.platform === 'ios' ? 'They’re on an iPhone, so they’ll get a notification to tap. This can take a minute.' : 'This usually takes a few seconds.'}</Text>
          <View className="mt-4 w-full"><Button kind="soft" label="Done" onPress={() => setSheet(false)} /></View>
        </View>
      </Modal>
      <LiveSheet visible={pick} name={name} onClose={() => setPick(false)} onError={toast} />
      {toastNode}
    </View>
  );
}
