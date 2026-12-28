import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';

const crons = cronJobs();
crons.interval('prune old location points', { minutes: 30 }, internal.devices.pruneOldPoints);
crons.interval('met detection', { minutes: 5 }, internal.met.tick);
crons.interval('calendar sync and channel renewal', { hours: 1 }, internal.calendar.maintain);
crons.interval('forget old offline-replay ids', { hours: 6 }, internal.once.prune);
export default crons;
