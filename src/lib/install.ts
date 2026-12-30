// The iOS Keychain survives deleting the app; this marker (in KV, wiped on uninstall) tells a reinstall apart. Checked by install.check.ts.
export const INSTALL_MARK = 'installed';

type Kv = { getItemSync: (k: string) => string | null; setItemSync: (k: string, v: string) => void; getAllKeysSync: () => string[] };

/** True when this is a fresh iOS install, so the caller must delete the old Keychain items and then write the marker. */
export function isReinstall(ios: boolean, kv: Kv): boolean {
  try {
    if (kv.getItemSync(INSTALL_MARK)) return false;
    // Other keys already there = a phone updating from a build without the marker: keep its setup and upload key.
    if (ios && kv.getAllKeysSync().length === 0) return true;
    kv.setItemSync(INSTALL_MARK, '1');
  } catch {
    // unreadable (e.g. a background launch before first unlock) is not the same as missing
  }
  return false;
}
