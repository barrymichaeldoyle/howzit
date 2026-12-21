import { ConvexError, v } from 'convex/values'
import type { Doc, Id } from './_generated/dataModel'
import {
  internalMutation,
  internalQuery,
  type MutationCtx,
} from './_generated/server'
import { isDay, shiftDay } from './lib/day'
import { watchSession } from './lib/watchGym'
import { unitOf } from './lib/weight'
import { currentGym } from './gyms'
import {
  finishSessionArgs,
  finishSessionFor,
  saveSets,
  setsArgs,
  tickCardioArgs,
  tickCardioFor,
} from './lifts'

// The watch's gym session, reached through `/glance/gym` with the key the
// phone gave the watch. Each write runs the same code as the phone's gym
// screen, so the phone picks up a set ticked on the wrist as it would one
// told to the coach.

// Enough weeks back to find the last time each exercise was done, which
// is where weights start when the plan gives none.
const HISTORY_DAYS = 42
const HISTORY = 400

/** What the watch shows, or null when there is no session today. */
export const session = internalQuery({
  args: { profileId: v.id('profiles'), day: v.string() },
  handler: async (ctx, { profileId, day }) => {
    const profile = await ctx.db.get(profileId)
    if (profile === null || !isDay(day)) {
      return null
    }
    const plans = await ctx.db
      .query('plans')
      .withIndex('by_profile_and_day', (q) =>
        q
          .eq('profileId', profileId)
          .gte('day', shiftDay(day, -1))
          .lte('day', day),
      )
      .take(100)
    const lifts = await ctx.db
      .query('lifts')
      .withIndex('by_profile_and_day', (q) =>
        q
          .eq('profileId', profileId)
          .gte('day', shiftDay(day, -HISTORY_DAYS))
          .lte('day', day),
      )
      .order('desc')
      .take(HISTORY)
    return watchSession({
      plans,
      gym: await currentGym(ctx, profile),
      lifts: lifts.map((lift) => ({
        day: lift.day,
        exercise: lift.exercise,
        weightKg: lift.weightKg,
        reps: lift.reps,
        ...(lift.setWeightsKg === undefined
          ? {}
          : { setWeightsKg: lift.setWeightsKg }),
        ...(lift.timed === true ? { timed: true } : {}),
        at: lift._creationTime,
      })),
      today: day,
      now: Date.now(),
      unit: unitOf(profile),
    })
  },
})

async function owner(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
): Promise<Doc<'profiles'>> {
  const profile = await ctx.db.get(profileId)
  if (profile === null) {
    throw new ConvexError('Open Howzit on your iPhone to sign in again')
  }
  return profile
}

/** Every done set of one exercise, as `lifts.logSets` takes them. */
export const sets = internalMutation({
  args: { profileId: v.id('profiles'), ...setsArgs },
  handler: async (ctx, { profileId, ...args }) =>
    await saveSets(ctx, await owner(ctx, profileId), args),
})

/** A planned part done in minutes, on or off, as `lifts.tickCardio`. */
export const cardio = internalMutation({
  args: { profileId: v.id('profiles'), ...tickCardioArgs },
  handler: async (ctx, { profileId, ...args }) =>
    await tickCardioFor(ctx, await owner(ctx, profileId), args),
})

/**
 * Ticks the planned session off, as Finish does on the phone. A session
 * with no plan is finished from the phone, which knows which sets were
 * its own.
 */
export const finish = internalMutation({
  args: { profileId: v.id('profiles'), ...finishSessionArgs },
  handler: async (ctx, { profileId, ...args }) =>
    await finishSessionFor(ctx, await owner(ctx, profileId), args),
})
