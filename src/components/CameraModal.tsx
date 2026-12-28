import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import { useRef, useState } from 'react';
import { Alert, Linking, Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { msg } from '@/lib/error';

/** Full-screen in-app camera. Calls onShot with the saved file's uri. Shutter, flip, close. */
export function CameraModal({ visible, onClose, onShot }: { visible: boolean; onClose: () => void; onShot: (uri: string) => void }) {
  const { top, bottom } = useSafeAreaInsets();
  const [perm, ask] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [facing, setFacing] = useState<CameraType>('back');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const snap = async () => {
    if (!ready || busy) return;
    setBusy(true);
    try {
      const p = await cam.current?.takePictureAsync({ quality: 1 });
      if (p) onShot(p.uri);
    } catch (e) {
      Alert.alert("Couldn't take the photo", msg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 bg-black">
        {perm?.granted ? (
          <CameraView ref={cam} facing={facing} onCameraReady={() => setReady(true)} style={{ flex: 1 }} />
        ) : (
          <View className="flex-1 items-center justify-center gap-4 p-8">
            <Text className="text-center text-base text-white">TwoGether needs the camera to take a photo.</Text>
            {/* Once iOS has refused, asking again does nothing, so send them to Settings. */}
            <Pressable accessibilityRole="button" onPress={() => (perm && !perm.canAskAgain ? Linking.openSettings() : ask())} className="min-h-12 justify-center rounded-2xl bg-white px-6"><Text className="font-bold text-black">{perm && !perm.canAskAgain ? 'Open Settings' : 'Allow camera'}</Text></Pressable>
          </View>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel="Close camera" onPress={onClose} className="absolute left-4 size-11 items-center justify-center rounded-full bg-white/20" style={{ top: top + 8 }}>
          <Icon name="x" size={22} color="#fff" />
        </Pressable>
        {perm?.granted && (
          <View className="absolute inset-x-0 flex-row items-center justify-center" style={{ bottom: bottom + 28 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Take photo" disabled={!ready || busy} onPress={snap} className="size-[76px] items-center justify-center rounded-full border-[5px] border-white active:scale-95" style={{ opacity: ready && !busy ? 1 : 0.5 }}>
              <View className="size-[58px] rounded-full bg-white" />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Flip camera" onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))} className="absolute right-8 size-12 items-center justify-center rounded-full bg-white/20">
              <Icon name="swap" size={24} color="#fff" />
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}
