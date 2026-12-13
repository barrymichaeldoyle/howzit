import { ConvexError, v } from 'convex/values'
import type { Doc } from './_generated/dataModel'
import { mutation, query, type MutationCtx } from './_generated/server'
import { findProfile, requireProfile } from './lib/auth'
import { isDay, shiftDay } from './lib/day'
import { cleanHealth, healthFigures } from './lib/health'
import {
  BACKFILL_DAYS,
  cleanHealthWorkout,
  healthWeight,
  healthWorkout,
  offersHealth,
  workoutsToAdd,
  type HealthWorkout,
} from './lib/healthImport'
import { LIMITS } from './lib/person'
import { recordWeight } from './lib/records'
import { refreshDay } from './lib/stats'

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

/** Whether Today should offer to connect Apple Health on `today`. */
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

  // Workouts, a day at a time, leaving out any already looked at.
  const fresh = new Map<string, HealthWorkout[]>()
  for (const raw of workouts) {
    const workout = cleanHealthWorkout(raw)
    if (workout === null) {
      continue
    }
    const seen = await ctx.db
      .query('healthImports')
      .withIndex('by_profile_and_health', (q) =>
        q.eq('profileId', profile._id).eq('healthId', workout.id),
      )
      .first()
    if (seen === null) {
      fresh.set(workout.day, [...(fresh.get(workout.day) ?? []), workout])
    }
  }
  for (const [day, incoming] of fresh) {
    const logged = await ctx.db
      .query('workouts')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).eq('day', day),
      )
      .take(50)
    const seen = await ctx.db
      .query('healthImports')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).eq('day', day),
      )
      .take(50)
    // Only sessions the person logged can stand for one from Apple Health,
    // and each only once: those that matched in an earlier sync are spent.
    const imported = logged.filter((workout) => workout.fromHealth === true)
    const spent = Math.max(0, seen.length - imported.length)
    const own = logged
      .filter((workout) => workout.fromHealth !== true)
      .slice(spent)
    for (const workout of workoutsToAdd(own, incoming)) {
      await ctx.db.insert('workouts', {
        profileId: profile._id,
        day,
        description: workout.description,
        minutes: workout.minutes,
        energyKj: workout.energyKj,
        fromHealth: true,
      })
    }
    for (const workout of incoming) {
      await ctx.db.insert('healthImports', {
        profileId: profile._id,
        day,
        healthId: workout.id,
      })
    }
    await refreshDay(ctx, profile._id, day)
  }

  // Weigh-ins, oldest first so the profile ends on the newest. A day the
  // person weighed in by hand is left as they entered it.
  for (const { day, kg } of weights.toSorted((a, b) =>
    a.day.localeCompare(b.day),
  )) {
    if (!(kg >= LIMITS.weightKg.min) || !(kg <= LIMITS.weightKg.max)) {
      continue
    }
    const sameDay = await ctx.db
      .query('weights')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).eq('day', day),
      )
      .first()
    if (sameDay === null) {
      const current = await ctx.db.get(profile._id)
      if (current !== null) {
        await recordWeight(ctx, current, day, Math.round(kg * 10) / 10)
      }
    }
  }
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
