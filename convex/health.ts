import { ConvexError, v } from 'convex/values'
import type { Doc } from './_generated/dataModel'
import { mutation, query, type MutationCtx } from './_generated/server'
import { findProfile, requireProfile } from './lib/auth'
import { isDay, shiftDay } from './lib/day'
import { cleanHealth, cleanNight, healthFigures } from './lib/health'
import {
  BACKFILL_DAYS,
  healthWeight,
  healthWorkout,
  offersHealth,
  type HealthWorkout,
} from './lib/healthImport'
import { storeWeights, storeWorkouts } from './lib/healthStore'

// What the phone reads from Apple Health, once the person connects it:
// daily figures for the coach, and workouts and weigh-ins for the log.
// The app only reads. Nothing is ever written back to Apple Health.

const SYNC_DAYS = 3
// Room for a few sessions a day across the whole import.
const MAX_WORKOUTS = 150

const healthDay = v.object({ day: v.string(), ...healthFigures })
const batch = {
  days: v.array(healthDay),
  // Left out by app versions from before workouts and weight were read.
  workouts: v.optional(v.array(healthWorkout)),
  weights: v.optional(v.array(healthWeight)),
}

/** Remembers that the person chose to share Apple Health with the coach. */
export const connect = mutation({
  args: {},
  handler: async (ctx) => {
    const profile = await requireProfile(ctx)
    await ctx.db.patch(profile._id, { appleHealth: true })
  },
})

/**
 * Stops sharing and deletes the daily figures already stored. Workouts and
 * weigh-ins that were brought into the log stay, since they are the
 * person's log now and can be removed there one at a time.
 */
export const disconnect = mutation({
  args: {},
  handler: async (ctx) => {
    const profile = await requireProfile(ctx)
    await ctx.db.patch(profile._id, {
      appleHealth: false,
      healthBackfilledAt: undefined,
    })
    const rows = await ctx.db
      .query('healthDays')
      .withIndex('by_profile_and_day', (q) => q.eq('profileId', profile._id))
      .take(1000)
    for (const row of rows) {
      await ctx.db.delete(row._id)
    }
  },
})

/**
 * Whether Today should offer to connect Apple Health on `today`. Kept,
 * with `dismissPrompt`, for app versions from before that card went.
 */
export const prompt = query({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    const profile = await findProfile(ctx)
    if (profile === null || !isDay(today)) {
      return false
    }
    return offersHealth({
      appleHealth: profile.appleHealth,
      onboardedDay:
        profile.onboardedAt === undefined
          ? undefined
          : new Date(profile.onboardedAt).toISOString().slice(0, 10),
      asked: profile.healthAsked,
      today,
    })
  },
})

/** "Not now" on Today's offer. It comes back later, a few times at most. */
export const dismissPrompt = mutation({
  args: { day: v.string() },
  handler: async (ctx, { day }) => {
    const profile = await requireProfile(ctx)
    if (!isDay(day)) {
      throw new ConvexError('Check the date and time on your phone')
    }
    await ctx.db.patch(profile._id, {
      healthAsked: { times: (profile.healthAsked?.times ?? 0) + 1, day },
    })
  },
})

type Batch = {
  days: ({ day: string } & Parameters<typeof cleanHealth>[0])[]
  workouts?: HealthWorkout[] | undefined
  weights?: { day: string; kg: number }[] | undefined
}

/** Stores a batch from the phone, covering at most `maxDays` days. */
async function store(
  ctx: MutationCtx,
  profile: Doc<'profiles'>,
  { days, workouts = [], weights = [] }: Batch,
  maxDays: number,
): Promise<void> {
  if (
    days.length > maxDays ||
    weights.length > maxDays ||
    workouts.length > MAX_WORKOUTS
  ) {
    throw new ConvexError(`At most ${maxDays} days at a time`)
  }
  // A day either side of the server's date allows for any timezone.
  const serverDay = new Date(Date.now()).toISOString().slice(0, 10)
  const newest = shiftDay(serverDay, 1)
  const oldest = shiftDay(serverDay, -maxDays - 1)
  const inRange = (day: string) => isDay(day) && day <= newest && day >= oldest
  for (const { day } of [...days, ...workouts, ...weights]) {
    if (!inRange(day)) {
      throw new ConvexError('Check the date and time on your phone')
    }
  }

  for (const { day, ...raw } of days) {
    const night = cleanNight(raw.night)
    const figures = {
      ...cleanHealth(raw),
      ...(night === undefined ? {} : { night }),
    }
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

  await storeWorkouts(ctx, profile._id, workouts, 'apple')
  await storeWeights(ctx, profile._id, weights)
}

/** Replaces the stored figures for the last few days and adds what is new. */
export const sync = mutation({
  args: batch,
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    // A sync already on its way when the person disconnects is dropped.
    if (profile.appleHealth !== true) {
      return
    }
    await store(ctx, profile, args, SYNC_DAYS)
  },
})

/**
 * The first import after connecting: the last four weeks, so Today and
 * Progress have something to show on day one. Runs once per connection.
 */
export const backfill = mutation({
  args: batch,
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    if (
      profile.appleHealth !== true ||
      profile.healthBackfilledAt !== undefined
    ) {
      return
    }
    await store(ctx, profile, args, BACKFILL_DAYS)
    await ctx.db.patch(profile._id, { healthBackfilledAt: Date.now() })
  },
})
