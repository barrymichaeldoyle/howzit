import { ConvexError, v } from 'convex/values'
import { mutation } from './_generated/server'
import { requireProfile } from './lib/auth'
import { isCurrentDay, isDay } from './lib/day'
import { LIMITS } from './lib/person'
import { recordWeight } from './lib/records'
import { refreshDay } from './lib/stats'

// Changes a person makes to their own log by hand, without the coach.

export const removeEntry = mutation({
  args: { entryId: v.id('entries') },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    const entry = await ctx.db.get(args.entryId)
    if (entry === null || entry.profileId !== profile._id) {
      throw new ConvexError('That entry is not in your log')
    }
    await ctx.db.delete(entry._id)
    await refreshDay(ctx, profile._id, entry.day)
  },
})

export const removeWorkout = mutation({
  args: { workoutId: v.id('workouts') },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    const workout = await ctx.db.get(args.workoutId)
    if (workout === null || workout.profileId !== profile._id) {
      throw new ConvexError('That workout is not in your log')
    }
    await ctx.db.delete(workout._id)
    await refreshDay(ctx, profile._id, workout.day)
  },
})

export const removeLift = mutation({
  args: { liftId: v.id('lifts') },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    const lift = await ctx.db.get(args.liftId)
    if (lift === null || lift.profileId !== profile._id) {
      throw new ConvexError('That exercise is not in your log')
    }
    await ctx.db.delete(lift._id)
  },
})

export const logWeight = mutation({
  args: { kg: v.number(), day: v.string() },
  handler: async (ctx, args) => {
    // A weigh-in by hand is always for today. A future one would stay the
    // newest for good and freeze the profile's weight.
    if (!isDay(args.day) || !isCurrentDay(args.day, Date.now())) {
      throw new ConvexError('Check the date and time on your phone')
    }
    const { min, max } = LIMITS.weightKg
    if (!(args.kg >= min) || !(args.kg <= max)) {
      throw new ConvexError(`Weight must be between ${min} and ${max} kg`)
    }
    const profile = await requireProfile(ctx)
    await recordWeight(ctx, profile, args.day, args.kg)
  },
})
