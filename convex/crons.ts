import { cronJobs } from 'convex/server'
import { internal } from './_generated/api'

const crons = cronJobs()

// Shortly after the UTC day turns, so each routine gains its next day.
crons.cron('extend routines', '10 0 * * *', internal.routines.extend, {
  cursor: null,
})

// On the hour, so each phone's local 18:00 is seen once.
crons.cron('nudge people who drifted away', '0 * * * *', internal.push.sweep, {
  cursor: null,
})

export default crons
