import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';

const crons = cronJobs();
crons.interval('prune old location points', { minutes: 30 }, internal.devices.pruneOldPoints);
crons.interval('met detection', { minutes: 5 }, internal.met.tick);
crons.interval('calendar sync and channel renewal', { hours: 1 }, internal.calendar.maintain);
crons.interval('forget old offline-replay ids', { hours: 6 }, internal.once.prune);
crons.daily('countdown reminders', { hourUTC: 8, minuteUTC: 0 }, internal.milestones.remind); // 08:00 or 09:00 in Dublin
crons.cron('top up naughty cards from the AI box', '0 4 * * *', internal.ai.daily, {});
export default crons;
