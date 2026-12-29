import { ConvexError, v } from 'convex/values'
import { mutation } from './_generated/server'
import { requireProfile } from './lib/auth'
import { isCurrentDay, isDay } from './lib/day'
import { isClockTime, LIMITS } from './lib/person'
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

// Wide enough for a whole day's food in one entry, tight enough to catch a
// slipped digit.
const MAX_ENERGY_KJ = 30_000
const MAX_GRAMS = 500
const MAX_DESCRIPTION = 200

function checkGrams(label: string, grams: number | undefined) {
  if (grams !== undefined && !(grams >= 0 && grams <= MAX_GRAMS)) {
    throw new ConvexError(`${label} must be between 0 and ${MAX_GRAMS} g`)
  }
}

/**
 * Corrects a food entry by hand. Saturated fat, fibre and the time are
 * cleared when left out, so an emptied field does not keep its old value.
 */
export const editEntry = mutation({
  args: {
    entryId: v.id('entries'),
    description: v.string(),
    energyKj: v.number(),
    proteinG: v.number(),
    satFatG: v.optional(v.number()),
    fibreG: v.optional(v.number()),
    time: v.optional(v.string()),
  },
  handler: async (ctx, { entryId, ...fields }) => {
    const profile = await requireProfile(ctx)
    const entry = await ctx.db.get(entryId)
    if (entry === null || entry.profileId !== profile._id) {
      throw new ConvexError('That entry is not in your log')
    }
    const description = fields.description.trim()
    if (description === '' || description.length > MAX_DESCRIPTION) {
      throw new ConvexError(
        `Describe the food in 1 to ${MAX_DESCRIPTION} characters`,
      )
    }
    if (!(fields.energyKj >= 0 && fields.energyKj <= MAX_ENERGY_KJ)) {
      throw new ConvexError('That energy figure looks wrong')
    }
    checkGrams('Protein', fields.proteinG)
    checkGrams('Saturated fat', fields.satFatG)
    checkGrams('Fibre', fields.fibreG)
    if (fields.time !== undefined && !isClockTime(fields.time)) {
      throw new ConvexError('Give the time as HH:MM')
    }
    await ctx.db.patch(entry._id, {
      description,
      energyKj: Math.round(fields.energyKj),
      proteinG: fields.proteinG,
      satFatG: fields.satFatG,
      fibreG: fields.fibreG,
      time: fields.time,
    })
    await refreshDay(ctx, profile._id, entry.day)
  },
})

const MAX_WORKOUT_MINUTES = 24 * 60
const MAX_WORKOUT_KJ = 20_000

/**
 * Corrects a workout by hand. Zero minutes or energy means unknown. Changed
 * in place, so a gym session stays one a watch's recording can measure.
 */
export const editWorkout = mutation({
  args: {
    workoutId: v.id('workouts'),
    description: v.string(),
    minutes: v.number(),
    energyKj: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { workoutId, ...fields }) => {
    const profile = await requireProfile(ctx)
    const workout = await ctx.db.get(workoutId)
    if (workout === null || workout.profileId !== profile._id) {
      throw new ConvexError('That workout is not in your log')
    }
    if (workout.fromHealth === true) {
      throw new ConvexError('Your watch measured this workout')
    }
    const description = fields.description.trim()
    if (description === '' || description.length > MAX_DESCRIPTION) {
      throw new ConvexError(
        `Describe the workout in 1 to ${MAX_DESCRIPTION} characters`,
      )
    }
    if (!(fields.minutes >= 0 && fields.minutes <= MAX_WORKOUT_MINUTES)) {
      throw new ConvexError('That length looks wrong')
    }
    if (!(fields.energyKj >= 0 && fields.energyKj <= MAX_WORKOUT_KJ)) {
      throw new ConvexError('That energy figure looks wrong')
    }
    await ctx.db.patch(workout._id, {
      description,
      minutes: Math.round(fields.minutes),
      energyKj: Math.round(fields.energyKj),
    })
    await refreshDay(ctx, profile._id, workout.day)
    return null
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
