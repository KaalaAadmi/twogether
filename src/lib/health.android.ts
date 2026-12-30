import { getGrantedPermissions, getSdkStatus, initialize, openHealthConnectSettings, readRecords, requestPermission, SdkAvailabilityStatus } from 'react-native-health-connect';

import { periodsFrom } from '@convex/rules';

import { localDate } from '@/lib/calendar';

import type { HealthRead } from './health';

export const healthAvailable = true;

async function ready() {
  if ((await getSdkStatus()) !== SdkAvailabilityStatus.SDK_AVAILABLE) throw new Error('Health Connect is not available on this phone. Install or update it from the Play Store.');
  if (!(await initialize())) throw new Error("Couldn't open Health Connect.");
}
const canRead = async () => (await getGrantedPermissions()).some((p) => p.accessType === 'read' && p.recordType === 'MenstruationPeriod');

// History too: without it Android only returns the last 30 days, too little for an average cycle length.
export async function requestHealth() {
  await ready();
  await requestPermission([
    { accessType: 'read', recordType: 'MenstruationPeriod' },
    { accessType: 'read', recordType: 'ReadHealthDataHistory' },
  ]);
  return canRead();
}

/** What Health Connect holds for the past ~13 months, or null without permission. Flow is only read when she shares it. */
export async function readPeriods(flow: boolean): Promise<HealthRead | null> {
  await ready();
  if (!(await canRead())) return null;
  const timeRangeFilter = { operator: 'between', startTime: new Date(Date.now() - 400 * 86_400_000).toISOString(), endTime: new Date().toISOString() } as const;
  // The library types these as instants; Health Connect returns a period as an interval.
  const periods = (await readRecords('MenstruationPeriod', { timeRangeFilter })).records as unknown as { startTime: string; endTime: string; metadata?: { dataOrigin?: string } }[];
  const flows = flow ? (await readRecords('MenstruationFlow', { timeRangeFilter })).records : [];
  const day = (iso: string) => localDate(Date.parse(iso));
  return {
    periods: periodsFrom(periods.map((p) => ({ startDate: day(p.startTime), endDate: day(p.endTime) })), flows.map((f) => ({ date: day((f as { time: string }).time), flow: f.flow ?? 0 }))),
    sourceApp: periods.at(-1)?.metadata?.dataOrigin, // records come oldest first
  };
}

export const openHealth = () => openHealthConnectSettings();
