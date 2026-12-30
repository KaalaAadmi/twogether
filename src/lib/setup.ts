import * as SecureStore from 'expo-secure-store';
import KV from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { clearUploadKey } from '@/lib/device';
import { INSTALL_MARK, isReinstall } from '@/lib/install';

const DONE = 'setupDone';
const LOCK = 'lockOk';
const read = (k: string) => {
  try {
    return SecureStore.getItem(k) === '1';
  } catch {
    return false; // ponytail: failed read just re-runs the (idempotent) step
  }
};
const write = (k: string, on: boolean) => {
  try {
    SecureStore.setItem(k, on ? '1' : '0');
  } catch {
    // still proceeds this session
  }
};
const forget = () => Promise.all([SecureStore.deleteItemAsync(DONE), SecureStore.deleteItemAsync(LOCK), clearUploadKey()]);

// Runs before the store below reads anything.
const reinstalled = isReinstall(Platform.OS === 'ios', KV);
if (reinstalled) {
  // The writes are synchronous, so the reads below already see them; the deletes finish just after.
  write(DONE, false);
  write(LOCK, false);
  forget().then(() => KV.setItemSync(INSTALL_MARK, '1')).catch(() => {}); // failed = tried again next launch
}

// Per phone, not per account: a new phone must register its own upload key and permissions.
// lockOk = the test unlock in first run succeeded. A phone that already finished setup before this step existed counts as done.
export const useSetup = create<{ done: boolean; lockOk: boolean; finish: () => void; reset: () => Promise<void>; setLockOk: (on: boolean) => void }>((set) => ({
  done: read(DONE),
  lockOk: read(LOCK) || read(DONE),
  finish: () => {
    write(DONE, true);
    set({ done: true });
  },
  /** Sign-out: forget setup and the upload key, so signing in again runs first run. */
  reset: async () => {
    set({ done: false, lockOk: false });
    await forget();
  },
  setLockOk: (on) => {
    write(LOCK, on);
    set({ lockOk: on });
  },
}));
