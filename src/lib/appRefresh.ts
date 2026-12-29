import { requireOptionalNativeModule } from 'expo';

// null on Android, and on an iOS build made before the module existed.
const native = requireOptionalNativeModule<{ isAvailableAsync(): Promise<boolean> }>('AppRefresh');

/** Is Background App Refresh on for this app? null = this build can't tell. */
export const backgroundRefreshOn = async () => (native ? native.isAvailableAsync() : null);
