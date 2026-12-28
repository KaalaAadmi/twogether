import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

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

// Per phone, not per account: a new phone must register its own upload key and permissions.
// lockOk = the test unlock in first run succeeded. A phone that already finished setup before this step existed counts as done.
export const useSetup = create<{ done: boolean; lockOk: boolean; finish: () => void; reset: () => void; setLockOk: (on: boolean) => void }>((set) => ({
  done: read(DONE),
  lockOk: read(LOCK) || read(DONE),
  finish: () => {
    write(DONE, true);
    set({ done: true });
  },
  reset: () => {
    write(DONE, false);
    write(LOCK, false);
    set({ done: false, lockOk: false });
  },
  setLockOk: (on) => {
    write(LOCK, on);
    set({ lockOk: on });
  },
}));
