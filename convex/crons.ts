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

// Monday morning in South Africa: the week's gap reports, by email.
crons.cron('email gap reports', '0 5 * * 1', internal.gaps.sendDigest, {})

// Early morning in South Africa: a warning if yesterday's AI spend, or one
// person's, was out of line.
crons.cron('check AI spend', '0 4 * * *', internal.spend.check, {})

// Monday, after the daily check: anyone who cost more over 30 days than a
// month of Plus brings in.
crons.cron(
  'check AI spend per person over a month',
  '30 4 * * 1',
  internal.spend.checkMonth,
  {},
)

export default crons
