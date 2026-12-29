// Health Connect is Android only; health.android.ts is the real one, so iOS never loads the native module.
import type { Period } from '@convex/rules';

export type HealthRead = { periods: Period[]; sourceApp?: string };
export const healthAvailable: boolean = false;
export const requestHealth = async (): Promise<boolean> => false;
export const readPeriods = async (_flow: boolean): Promise<HealthRead | null> => null;
export const openHealth = () => {};
