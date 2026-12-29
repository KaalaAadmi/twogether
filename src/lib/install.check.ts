// Run: node src/lib/install.check.ts
import assert from 'node:assert/strict';
import { INSTALL_MARK, isReinstall } from './install.ts';

const kv = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { m, getItemSync: (k: string) => m.get(k) ?? null, setItemSync: (k: string, v: string) => void m.set(k, v), getAllKeysSync: () => [...m.keys()] };
};

const fresh = kv();
assert.equal(isReinstall(true, fresh), true, 'empty storage on iOS is a fresh install');
assert.equal(fresh.m.has(INSTALL_MARK), false, 'the caller writes the marker, after the Keychain is cleared');
assert.equal(isReinstall(true, kv({ [INSTALL_MARK]: '1' })), false);
const update = kv({ 'tracking-config': '2:normal' });
assert.equal(isReinstall(true, update), false, 'an update in place keeps its setup');
assert.equal(update.m.get(INSTALL_MARK), '1');
assert.equal(isReinstall(false, kv()), false, 'Android wipes SecureStore on uninstall by itself');
assert.equal(isReinstall(true, { ...kv(), getItemSync: () => { throw new Error('locked'); } }), false, 'a failed read deletes nothing');
console.log('install ok');
