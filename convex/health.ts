import { ConvexError, v } from 'convex/values'
import { mutation } from './_generated/server'
import { requireProfile } from './lib/auth'
import { isDay, shiftDay } from './lib/day'
import { cleanHealth, healthFigures } from './lib/health'

// Figures the phone reads from Apple Health, once the person connects it.
// The app only reads. Nothing is ever written back to Apple Health.

const MAX_DAYS = 3

/** Remembers that the person chose to share Apple Health with the coach. */
export const connect = mutation({
  args: {},
  handler: async (ctx) => {
    const profile = await requireProfile(ctx)
    await ctx.db.patch(profile._id, { appleHealth: true })
  },
})

/** Stops sharing and deletes every figure already stored. */
export const disconnect = mutation({
  args: {},
  handler: async (ctx) => {
    const profile = await requireProfile(ctx)
    await ctx.db.patch(profile._id, { appleHealth: false })
    const rows = await ctx.db
      .query('healthDays')
      .withIndex('by_profile_and_day', (q) => q.eq('profileId', profile._id))
      .take(1000)
    for (const row of rows) {
      await ctx.db.delete(row._id)
    }
  },
})

/** Replaces the stored figures for the last few days. */
export const sync = mutation({
  args: {
    days: v.array(v.object({ day: v.string(), ...healthFigures })),
  },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    // A sync already on its way when the person disconnects is dropped.
    if (profile.appleHealth !== true) {
      return
    }
    if (args.days.length > MAX_DAYS) {
      throw new ConvexError(`At most ${MAX_DAYS} days at a time`)
    }
    // A day either side of the server's date allows for any timezone.
    const serverDay = new Date(Date.now()).toISOString().slice(0, 10)
    const newest = shiftDay(serverDay, 1)
    const oldest = shiftDay(serverDay, -MAX_DAYS - 1)
    for (const { day, ...raw } of args.days) {
      if (!isDay(day) || day > newest || day < oldest) {
        throw new ConvexError('Check the date and time on your phone')
      }
      const figures = cleanHealth(raw)
      const existing = await ctx.db
        .query('healthDays')
        .withIndex('by_profile_and_day', (q) =>
          q.eq('profileId', profile._id).eq('day', day),
        )
        .unique()
      if (existing !== null) {
        await ctx.db.replace(existing._id, {
          profileId: profile._id,
          day,
          ...figures,
        })
      } else if (Object.keys(figures).length > 0) {
        await ctx.db.insert('healthDays', {
          profileId: profile._id,
          day,
          ...figures,
        })
      }
    }
  },
})
