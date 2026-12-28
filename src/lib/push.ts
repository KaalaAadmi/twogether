import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { registerRefreshTask } from '@/tasks/refresh';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

type SetToken = (a: { platform: 'ios' | 'android'; token: string }) => Promise<unknown>;

/** Creates Android channels, then sends this phone's Expo push token to the server. Quietly does nothing without permission or an EAS project id. */
export async function registerPush(setToken: SetToken) {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Updates', importance: 5 /* DEFAULT */ });
    // Ongoing distance on her lock screen: silent, low-key, replaced in place by the 'distance' data push.
    await Notifications.setNotificationChannelAsync('distance', { name: 'Distance to your partner', importance: 4 /* LOW */, showBadge: false });
    await Notifications.setNotificationChannelAsync('urgent', { name: 'Outfit checks', importance: 6 /* HIGH */, vibrationPattern: [0, 250, 150, 250] });
    await Notifications.setNotificationChannelAsync('nudge', {
      name: 'Nudges',
      importance: 6, // AndroidImportance.HIGH
      vibrationPattern: [0, 120, 80, 120, 80, 300], // da-da-daaa
    });
  }
  await registerRefreshTask().catch(() => {}); // ponytail: unsupported on a build without the native module; refresh then just doesn't happen
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  // ponytail: needs `eas init` (adds extra.eas.projectId); until then pushes just don't arrive
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  await setToken({ platform: Platform.OS === 'ios' ? 'ios' : 'android', token: data });
}
