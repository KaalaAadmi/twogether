import { useUser } from '@clerk/expo';
import { makeRedirectUri } from 'expo-auth-session';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { api } from '@convex/_generated/api';
import { useAction, useQuery } from 'convex/react';

import { msg } from '@/lib/error';

type Cal = { id: string; name: string; color: string };

export default function CalendarPick() {
  const list = useAction(api.calendar.calendars);
  const choose = useAction(api.calendar.choose);
  const { user } = useUser();
  const current = useQuery(api.users.me)?.couple?.calendarId;
  const [cals, setCals] = useState<Cal[]>();
  const [sel, setSel] = useState<string>();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => list({}).then((c) => { setErr(''); setCals(c); }).catch((e) => setErr(msg(e))), [list]);
  useEffect(() => { load(); }, [load]);

  // Asks Google for just the two Calendar scopes on the already-signed-in account (no sign-out needed).
  const allow = async () => {
    const acct = user?.externalAccounts.find((a) => a.provider === 'google');
    if (!acct) return setErr('Sign out and sign in with Google first.');
    try {
      const redirectUrl = makeRedirectUri({ path: 'calendar-callback' });
      const a = await acct.reauthorize({
        redirectUrl, oidcPrompt: 'consent',
        additionalScopes: ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.calendarlist.readonly'],
      });
      const url = a.verification?.externalVerificationRedirectURL;
      if (url) await WebBrowser.openAuthSessionAsync(url.toString(), redirectUrl, { preferEphemeralSession: true });
      await user?.reload();
      await load();
    } catch (e) {
      // Clerk errors carry the real reason (e.g. a redirect URL or scope problem); show it instead of guessing.
      const why = (e as { errors?: { longMessage?: string; message?: string }[] }).errors?.[0];
      setErr(`Couldn't connect Google Calendar. ${why?.longMessage ?? why?.message ?? (e instanceof Error ? e.message : '')}`.trim());
    }
  };
  const id = sel ?? current;

  const save = async () => {
    if (!id) return;
    setBusy(true);
    setErr('');
    try { await choose({ calendarId: id }); router.back(); } catch (e) { setErr(msg(e)); setBusy(false); }
  };

  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-3 p-5 pb-10" contentInsetAdjustmentBehavior="automatic">
      <Text className="text-muted">Pick the Google calendar you both use. You can change it later.</Text>
      {!cals && !err && <ActivityIndicator accessibilityLabel="Loading calendars" />}
      {!!cals?.length && <View accessibilityRole="radiogroup" className="overflow-hidden rounded-[22px] border border-line bg-surf">
        {cals.map((c, i) => (
          <Pressable key={c.id} accessibilityRole="radio" accessibilityState={{ selected: c.id === id }} onPress={() => setSel(c.id)} className={`min-h-14 flex-row items-center gap-3 px-4 ${i ? 'border-t border-line' : ''}`}>
            <View className="size-3.5 rounded-md" style={{ backgroundColor: c.color }} />
            <Text className="flex-1 font-semibold text-ink">{c.name}</Text>
            {c.id === id && <Text className="font-bold text-fresh">✓</Text>}
          </Pressable>
        ))}
      </View>}
      <Text className="text-xs text-muted">Events added in Samsung Calendar appear after Samsung syncs to Google.</Text>
      {!!err && (
        <View accessibilityRole="alert" className="gap-2 rounded-2xl border border-line bg-surf p-4">
          <Text className="text-alert">{err}</Text>
          {err.startsWith('Allow access') || err.startsWith("Couldn't connect") && (
            <Pressable accessibilityRole="button" onPress={allow} className="min-h-11 items-center justify-center rounded-xl bg-accent px-4"><Text className="font-bold text-white">Allow Google Calendar</Text></Pressable>
          )}
        </View>
      )}
      <Pressable accessibilityRole="button" disabled={!id || busy} onPress={save} className="min-h-12 items-center justify-center rounded-2xl bg-ink active:scale-[0.98]" style={{ opacity: !id || busy ? 0.5 : 1 }}>
        <Text className="font-bold text-bg">{busy ? 'Syncing…' : 'Use this calendar'}</Text>
      </Pressable>
    </ScrollView>
  );
}
