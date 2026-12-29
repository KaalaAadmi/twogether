import { presence } from '@/lib/presence';
import { stopHeartbeat } from '@/tasks/heartbeat';
import { stopLocationTask } from '@/tasks/location';
import { clearRegions } from '@/tasks/regions';

/** Stops everything that reports this phone's position: sign-out, unpair, or the partner unpairing. */
export async function stopSharing() {
  // Each on its own: one failing (e.g. permission already revoked) must not leave the others running.
  await Promise.allSettled([stopLocationTask(), clearRegions(), stopHeartbeat()]);
  // Last: stopLocationTask waits out an applyTracking in flight, which would otherwise start the module again.
  await presence?.stop().catch(() => {});
}
