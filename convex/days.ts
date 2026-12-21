import { healthOn, usualBefore } from './lib/healthDay'
import { ConvexError, v } from 'convex/values'
import { query } from './_generated/server'
import { findProfile } from './lib/auth'
import { daysEnding, isDay } from './lib/day'
import { dayTargetOf, trainingOn } from './lib/dayEnergy'
import { waterOn } from './lib/water'

const MAX_RANGE_DAYS = 35

function requireDay(day: string) {
  if (!isDay(day)) {
    throw new ConvexError('Day must be YYYY-MM-DD')
  }
}

/** Everything logged on one day, with totals, for the Today screen. */
export const get = query({
  args: { day: v.string() },
  handler: async (ctx, args) => {
    requireDay(args.day)
    const profile = await findProfile(ctx)
    if (profile === null) {
      return null
    }
    const entries = await ctx.db
      .query('entries')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).eq('day', args.day),
      )
      .take(200)
    const workouts = await ctx.db
      .query('workouts')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).eq('day', args.day),
      )
      .take(50)
    const weight = await ctx.db
      .query('weights')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).eq('day', args.day),
      )
      .unique()
    const health = await healthOn(ctx, profile._id, args.day)
    const lifts = await ctx.db
      .query('lifts')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).eq('day', args.day),
      )
      .take(40)

    let energyKj = 0
    let proteinG = 0
    // Null until an entry carries the figure. Older entries do not.
    let satFatG: number | null = null
    let fibreG: number | null = null
    for (const entry of entries) {
      energyKj += entry.energyKj
      proteinG += entry.proteinG
      if (entry.satFatG !== undefined) {
        satFatG = (satFatG ?? 0) + entry.satFatG
      }
      if (entry.fibreG !== undefined) {
        fibreG = (fibreG ?? 0) + entry.fibreG
      }
    }
    let burnedKj = 0
    let minutes = 0
    for (const workout of workouts) {
      burnedKj += workout.energyKj
      minutes += workout.minutes
    }
    return {
      entries,
      workouts,
      lifts,
      health:
        health === null
          ? null
          : {
              activeKj: health.figures.activeKj ?? null,
              steps: health.figures.steps ?? null,
              sleepMinutes: health.figures.sleepMinutes ?? null,
              night: health.figures.night ?? null,
              restingHr: health.figures.restingHr ?? null,
              hrvMs: health.figures.hrvMs ?? null,
              // Read only when there is a heart figure to set it against.
              usual:
                health.figures.restingHr === undefined &&
                health.figures.hrvMs === undefined
                  ? null
                  : await usualBefore(ctx, profile._id, args.day),
              sources: health.sources,
            },
      energyKj,
      proteinG,
      satFatG,
      fibreG,
      waterMl: await waterOn(ctx, profile._id, args.day),
      burnedKj,
      minutes,
      weightKg: weight?.kg ?? null,
      // The day's own energy target and the range that counts as on target.
      target: dayTargetOf(profile, await trainingOn(ctx, profile, args.day)),
    }
  },
})

/**
 * Totals for each of the `count` days ending on `last`, oldest first, for
 * the charts on the Progress screen. Days with nothing logged are included
 * as zeros.
 */
export const totals = query({
  args: { last: v.string(), count: v.number() },
  handler: async (ctx, args) => {
    requireDay(args.last)
    if (
      !Number.isInteger(args.count) ||
      args.count < 1 ||
      args.count > MAX_RANGE_DAYS
    ) {
      throw new ConvexError(`Count must be 1 to ${MAX_RANGE_DAYS}`)
    }
    const days = daysEnding(args.last, args.count)
    const byDay = new Map(
      days.map((day) => [
        day,
        {
          day,
          energyKj: 0,
          proteinG: 0,
          // Null when no entry that day has a figure, as on entries from
          // before they were estimated.
          fibreG: null as number | null,
          satFatG: null as number | null,
          minutes: 0,
          logged: false,
        },
      ]),
    )
    const profile = await findProfile(ctx)
    const first = days[0]
    if (profile === null || first === undefined) {
      return [...byDay.values()]
    }

    const entries = await ctx.db
      .query('entries')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).gte('day', first).lte('day', args.last),
      )
      .take(MAX_RANGE_DAYS * 100)
    for (const entry of entries) {
      const total = byDay.get(entry.day)
      if (total !== undefined) {
        total.energyKj += entry.energyKj
        total.proteinG += entry.proteinG
        if (entry.fibreG !== undefined) {
          total.fibreG = (total.fibreG ?? 0) + entry.fibreG
        }
        if (entry.satFatG !== undefined) {
          total.satFatG = (total.satFatG ?? 0) + entry.satFatG
        }
        total.logged = true
      }
    }
    const workouts = await ctx.db
      .query('workouts')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).gte('day', first).lte('day', args.last),
      )
      .take(MAX_RANGE_DAYS * 20)
    for (const workout of workouts) {
      const total = byDay.get(workout.day)
      if (total !== undefined) {
        total.minutes += workout.minutes
      }
    }
    return [...byDay.values()]
  },
})

/** The most recent weigh-ins, oldest first, for the weight chart. */
export const weights = query({
  args: {},
  handler: async (ctx) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      return []
    }
    const recent = await ctx.db
      .query('weights')
      .withIndex('by_profile_and_day', (q) => q.eq('profileId', profile._id))
      .order('desc')
      .take(90)
    return recent.toReversed().map(({ day, kg }) => ({ day, kg }))
  },
})
