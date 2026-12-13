import { v } from 'convex/values'
import { internal } from './_generated/api'
import { internalMutation } from './_generated/server'
import { shiftDay } from './lib/day'
import { fillRoutine, MAX_DAYS_AHEAD } from './lib/plan'

const BATCH = 100

/**
 * Keeps every routine two weeks ahead in the plan. Runs daily from
 * `crons.ts`, a page at a time. The server does not know anyone's
 * timezone, so it counts from the UTC day, which is at most a day off the
 * person's own.
 */
export const extend = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { cursor }) => {
    const utcDay = new Date().toISOString().slice(0, 10)
    const through = shiftDay(utcDay, MAX_DAYS_AHEAD)
    const page = await ctx.db
      .query('routines')
      .paginate({ cursor, numItems: BATCH })
    for (const routine of page.page) {
      await fillRoutine(ctx, routine, through)
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.routines.extend, {
        cursor: page.continueCursor,
      })
    }
    return null
  },
})
