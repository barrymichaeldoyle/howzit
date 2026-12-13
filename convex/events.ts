import { ConvexError, v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { findProfile, requireProfile } from './lib/auth'
import { isDay } from './lib/day'
import { MAX_EVENTS } from './lib/event'

/** The caller's events from `today` on, soonest first. */
export const upcoming = query({
  args: { today: v.string() },
  handler: async (ctx, args) => {
    if (!isDay(args.today)) {
      throw new ConvexError('Day must be YYYY-MM-DD')
    }
    const profile = await findProfile(ctx)
    if (profile === null) {
      return []
    }
    const events = await ctx.db
      .query('events')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).gte('day', args.today),
      )
      .take(MAX_EVENTS)
    return events.map(({ _id, day, title, details }) => ({
      _id,
      day,
      title,
      details,
    }))
  },
})

export const remove = mutation({
  args: { eventId: v.id('events') },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    const event = await ctx.db.get(args.eventId)
    if (event === null || event.profileId !== profile._id) {
      throw new ConvexError('That is not one of your events')
    }
    await ctx.db.delete(event._id)
    return null
  },
})
