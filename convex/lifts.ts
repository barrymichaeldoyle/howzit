import { ConvexError, v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { findProfile, requireProfile } from './lib/auth'
import { isCurrentDay, isDay } from './lib/day'
import { MAX_LIFTS_PER_DAY, saveLift } from './lib/lift'
import { completePlan } from './lib/plan'
import { refreshDay } from './lib/stats'

// Enough for a couple of years of three sessions a week, about six
// exercises each, while staying one cheap read.
const HISTORY = 1500

/**
 * Every exercise the person has logged, newest day first, for the
 * strength history on Progress and each exercise's own screen.
 */
export const history = query({
  args: {},
  handler: async (ctx) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      return []
    }
    const lifts = await ctx.db
      .query('lifts')
      .withIndex('by_profile_and_day', (q) => q.eq('profileId', profile._id))
      .order('desc')
      .take(HISTORY)
    return lifts.map(
      ({ _id, day, exercise, weightKg, reps, setWeightsKg }) => ({
        _id,
        day,
        exercise,
        weightKg,
        reps,
        ...(setWeightsKg === undefined ? {} : { setWeightsKg }),
      }),
    )
  },
})

const MAX_SESSION_MINUTES = 300

/**
 * Saves a session done in gym mode: each exercise with the sets ticked
 * off, then the plan it came from as done, with the minutes it really
 * took. `today` is the device's day.
 */
export const finishSession = mutation({
  args: {
    today: v.string(),
    planId: v.id('plans'),
    minutes: v.number(),
    lifts: v.array(
      v.object({
        exercise: v.string(),
        weightKg: v.number(),
        reps: v.array(v.number()),
      }),
    ),
  },
  handler: async (ctx, args) => {
    if (!isDay(args.today) || !isCurrentDay(args.today, Date.now())) {
      throw new ConvexError('Check the date and time on your phone')
    }
    const profile = await requireProfile(ctx)
    const plan = await ctx.db.get(args.planId)
    if (plan === null || plan.profileId !== profile._id) {
      throw new ConvexError('That is not in your plan')
    }
    if (plan.day > args.today) {
      throw new ConvexError('That is planned for a later day')
    }
    if (args.lifts.length > MAX_LIFTS_PER_DAY) {
      throw new ConvexError(`At most ${MAX_LIFTS_PER_DAY} exercises`)
    }
    for (const lift of args.lifts) {
      const exercise = lift.exercise.trim().slice(0, 80)
      const fine =
        exercise !== '' &&
        Number.isFinite(lift.weightKg) &&
        lift.weightKg >= 0 &&
        lift.weightKg <= 1000 &&
        lift.reps.length > 0 &&
        lift.reps.length <= 20 &&
        lift.reps.every(
          (reps) => Number.isInteger(reps) && reps > 0 && reps <= 200,
        )
      if (!fine) {
        throw new ConvexError(`Check the sets for ${lift.exercise}`)
      }
      await saveLift(ctx, profile._id, args.today, { ...lift, exercise })
    }
    if (plan.doneAt === undefined) {
      const logged = await completePlan(ctx, { ...plan, day: args.today }, true)
      const minutes = Math.min(
        Math.max(Math.round(args.minutes), 0),
        MAX_SESSION_MINUTES,
      )
      if (logged?.kind === 'workout' && minutes > 0) {
        // Energy scales with the time it really took.
        const energyKj =
          plan.minutes > 0
            ? (plan.energyKj * minutes) / plan.minutes
            : plan.energyKj
        await ctx.db.patch(logged.id, { minutes, energyKj })
        await refreshDay(ctx, profile._id, args.today)
      }
      if (plan.day !== args.today) {
        // Done on a later day than planned: the planned day's target drops
        // the session it no longer expects.
        await refreshDay(ctx, profile._id, plan.day)
      }
    }
    return null
  },
})
