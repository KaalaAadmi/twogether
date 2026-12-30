// The iOS low-power location module (modules/ios-presence). null on Android, and on an iOS build made before it existed.
import { requireOptionalNativeModule, type NativeModule } from 'expo';

export type NativeUpload = { at: number; trigger: string; ok: boolean; status?: number; body?: string };
export type PresenceEvent = { at: number; kind: string; status: string; accuracyM?: number; radiusM?: number };
export type PresenceStatus = {
  enabled: boolean;
  slc: boolean;
  visits: boolean;
  region: boolean;
  queued: number;
  lastUpload?: NativeUpload;
  lastEvent?: PresenceEvent;
};

declare class Presence extends NativeModule<{ onUpload: (upload: NativeUpload) => void }> {
  configure(siteUrl: string, uploadKey: string): Promise<void>;
  requestFixAndUpload(trigger: string): Promise<boolean>;
  startNormal(): Promise<void>;
  stop(): Promise<void>;
  holdStill(lat: number, lng: number, accuracyM: number): Promise<void>;
  rearm(): Promise<void>;
  status(): Promise<PresenceStatus>;
  recentLog(): Promise<PresenceEvent[]>;
}

export const presence = requireOptionalNativeModule<Presence>('Presence');
/** The native module's own region. It can also reach the geofencing task, which must ignore it. */
export const PRESENCE_REGION = 'twogether.presence.still';
