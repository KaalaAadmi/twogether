import { useAuth } from '@clerk/expo';
import * as LocalAuthentication from 'expo-local-authentication';
import { useState } from 'react';
import { View } from 'react-native';

import { Banner, Button, FaceGlyph, FirstRun, H1, Sub } from '@/components/ui';
import { useBiometricKind } from '@/lib/lock';
import { useSetup } from '@/lib/setup';

// First-run step 1 (mockup `applock`). Moves on only after a real test unlock succeeds.
export default function AppLock() {
  const kind = useBiometricKind();
  const { signOut } = useAuth();
  const setLockOk = useSetup((x) => x.setLockOk);
  const resetSetup = useSetup((x) => x.reset);
  const [msg, setMsg] = useState('');
  const face = kind === 'face';

  const turnOn = async () => {
    setMsg('');
    try {
      if ((await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) {
        return setMsg('This phone has no Face ID, fingerprint or passcode set up. Add one in the phone’s Settings, then try again.');
      }
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Test unlock' });
      if (r.success) setLockOk(true);
      else setMsg('The test unlock didn’t work. Try again.');
    } catch {
      setMsg('Something went wrong. Try again.');
    }
  };

  return (
    <FirstRun
      n={1}
      onBack={() => signOut().then(resetSetup).catch(() => setMsg('Could not go back. Check your connection.'))}
      footer={
        <>
          {!!msg && <Banner kind="bad">{msg}</Banner>}
          <Banner kind="info">We’ll run a quick test unlock to make sure it works.</Banner>
          <View className="h-1" />
          <Button label={face ? 'Turn on Face ID lock' : 'Turn on fingerprint lock'} onPress={turnOn} />
        </>
      }
    >
      <View className="mt-4 gap-2"><H1>Lock it down</H1><Sub>TwoGether covers itself whenever you leave and asks for your {face ? 'face' : 'fingerprint'} each time you return.</Sub></View>
      <View className="mt-6 self-center"><FaceGlyph name={kind} /></View>
    </FirstRun>
  );
}
