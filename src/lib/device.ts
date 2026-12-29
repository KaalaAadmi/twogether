import * as SecureStore from 'expo-secure-store';

export const UPLOAD_KEY = 'uploadKey';
export const siteUrl = () => process.env.EXPO_PUBLIC_CONVEX_SITE_URL!;

export const getUploadKey = () => SecureStore.getItemAsync(UPLOAD_KEY);
// Background tasks run on a locked phone, so the key must be readable after the first unlock (the default is "only while unlocked").
export const setUploadKey = (k: string) => SecureStore.setItemAsync(UPLOAD_KEY, k, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK });
/** Sign-out: without the key this phone can't upload, whatever wakes it. First run registers a new one. */
export const clearUploadKey = () => SecureStore.deleteItemAsync(UPLOAD_KEY);
/** Rewrites a key stored by an older build with the looser access. Call while the app is open. */
export async function unlockUploadKey() {
  const k = await getUploadKey();
  if (k) await setUploadKey(k);
}
