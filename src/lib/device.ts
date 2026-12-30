import * as SecureStore from 'expo-secure-store';

import { presence } from '@/lib/presence';

export const UPLOAD_KEY = 'uploadKey';
export const siteUrl = () => process.env.EXPO_PUBLIC_CONVEX_SITE_URL!;

export const getUploadKey = () => SecureStore.getItemAsync(UPLOAD_KEY);
// Background tasks run on a locked phone, so the key must be readable after the first unlock (the default is "only while unlocked").
export async function setUploadKey(k: string) {
  await SecureStore.setItemAsync(UPLOAD_KEY, k, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK });
  await presence?.configure(siteUrl(), k); // the native uploader keeps its own copy
}
type Renewer = () => Promise<string>;
let renewer: Renewer | null = null;
let renewing: Promise<string> | undefined;
/** Set by the app while it is signed in, paired and set up: registering needs that session. */
export const setKeyRenewer = (f: Renewer | null) => void (renewer = f);

/** A replacement for a key the server rejected, or null if this phone can't register now. */
export async function renewKey(used: string | null): Promise<string | null> {
  const current = await getUploadKey();
  if (current && current !== used) return current; // someone else already renewed it
  if (!renewer) return null;
  // One registration at a time: each one invalidates the key before it.
  renewing ??= renewer()
    .then(async (k) => {
      await setUploadKey(k);
      return k;
    })
    .finally(() => (renewing = undefined));
  // Convex queues a mutation while offline; don't hold the upload queue for it. A late answer is still stored.
  return Promise.race([renewing, new Promise<null>((resolve) => setTimeout(resolve, 8_000, null))]);
}
/** Sign-out: without the key this phone can't upload, whatever wakes it. First run registers a new one. */
export async function clearUploadKey() {
  await Promise.all([SecureStore.deleteItemAsync(UPLOAD_KEY), presence?.stop()]);
}
/** Rewrites a key stored by an older build with the looser access. Call while the app is open. */
export async function unlockUploadKey() {
  const k = await getUploadKey();
  if (k) await setUploadKey(k);
}
