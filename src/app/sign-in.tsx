import { useAuth, useSSO } from '@clerk/expo';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { Banner, Button } from '@/components/ui';
import { people } from '@/lib/theme';

export default function SignIn() {
  const { startSSOFlow } = useSSO();
  const { isSignedIn } = useAuth();
  const { top, bottom } = useSafeAreaInsets();
  const [error, setError] = useState('');
  const go = async () => {
    setError('');
    try {
      // Straight to Google (no Clerk page). Ephemeral session = no iOS "wants to use accounts.dev" prompt.
      // ponytail: typed as showInRecents-only by Clerk, but the option is passed through to expo-web-browser; you re-pick your Google account at each sign-in.
      const authSessionOptions = { preferEphemeralSession: true } as { showInRecents?: boolean };
      const { createdSessionId, setActive } = await startSSOFlow({ strategy: 'oauth_google', authSessionOptions });
      if (createdSessionId && setActive) await setActive({ session: createdSessionId });
      else setError('Sign-in was not completed. Try again.');
    } catch {
      setError('Sign-in failed. Check your connection and try again.');
    }
  };
  // This screen only renders while Convex says "not authenticated". Clerk being signed in
  // at the same time means Convex rejected the token (integration/issuer misconfigured).
  const rejected = isSignedIn && !error;
  return (
    <View className="flex-1 bg-bg px-4" style={{ paddingTop: top + 34 }}>
      {/* Mockup `signin`: two 190 px circles overlapping, multiplied. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="h-[190px] items-center justify-center">
        <View className="absolute left-[50px] size-[190px] rounded-full opacity-90" style={{ backgroundColor: people.him }} />
        <View className="absolute right-[50px] size-[190px] rounded-full opacity-[0.92]" style={{ backgroundColor: people.her, mixBlendMode: 'multiply' }} />
      </View>
      <Text accessibilityRole="header" className="mt-6 font-serif text-[32px] font-semibold leading-[35px] tracking-tight text-ink">Two lives.{'\n'}One together.</Text>
      <Text className="mt-3 max-w-[290px] text-[15px] leading-[21px] text-muted">A private place for exactly two people. Where you are, what you’re planning, the small moments between.</Text>
      <View className="mt-auto gap-3" style={{ paddingBottom: Math.max(bottom, 16) + 12 }}>
        {!!error && <Banner kind="bad">{error}</Banner>}
        {rejected && <Banner kind="bad">Signed in with Clerk, but the server rejected the token. In the Clerk dashboard, activate the Convex integration, then reopen the app.</Banner>}
        <Button kind="sec" label="Continue with Google" onPress={go} icon={<Icon name="g" size={20} color="ink" />} />
        <Text className="text-center text-[13px] text-muted">Private app for two. Installed directly, never in a store.</Text>
      </View>
    </View>
  );
}
