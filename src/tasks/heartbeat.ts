// iOS only. Imported once at startup so the task is defined at top level. iOS decides when it runs: 15 min is the minimum, not a promise.
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { sendFreshFix } from '@/tasks/location';

const HEARTBEAT_TASK = 'twogether-heartbeat';

TaskManager.defineTask(HEARTBEAT_TASK, async () =>
  (await sendFreshFix('heartbeat')) ? BackgroundTask.BackgroundTaskResult.Success : BackgroundTask.BackgroundTaskResult.Failed,
);

export async function startHeartbeat() {
  if (Platform.OS === 'ios') await BackgroundTask.registerTaskAsync(HEARTBEAT_TASK, { minimumInterval: 15 });
}

export async function stopHeartbeat() {
  if (Platform.OS === 'ios' && (await TaskManager.isTaskRegisteredAsync(HEARTBEAT_TASK))) await BackgroundTask.unregisterTaskAsync(HEARTBEAT_TASK);
}
