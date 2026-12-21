import type { Doc, Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import {
  cleanHealthWorkout,
  workoutsToAdd,
  type HealthWorkout,
} from './healthImport'
import { LIMITS } from './person'
import { tickPlannedTwin } from './plan'
import { recordWeight } from './records'
import { refreshDay } from './stats'
import { pairWithGym } from './watchSession'

// Bringing workouts and weigh-ins from a watch or phone into the log, for
// Apple Health and Garmin alike, without counting anything twice.

/** Adds the workouts not seen before, leaving out twins of logged ones. */
export async function storeWorkouts(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
  workouts: readonly (HealthWorkout & { device?: string | undefined })[],
  from: 'apple' | 'garmin',
): Promise<void> {
  const devices = new Map<string, string>()
  const fresh = new Map<string, HealthWorkout[]>()
  for (const raw of workouts) {
    if (raw.device !== undefined) {
      devices.set(raw.id, raw.device)
    }
    const workout = cleanHealthWorkout(raw)
    if (workout === null) {
      continue
    }
    const seen = await ctx.db
      .query('healthImports')
      .withIndex('by_profile_and_health', (q) =>
        q.eq('profileId', profileId).eq('healthId', workout.id),
      )
      .first()
    if (seen === null) {
      fresh.set(workout.day, [...(fresh.get(workout.day) ?? []), workout])
    }
  }
  for (const [day, all] of fresh) {
    const stored = await ctx.db
      .query('workouts')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profileId).eq('day', day),
      )
      .take(50)
    // The watch's recording of a session finished in gym mode measures
    // that session. It keeps the exercises as its name and takes the
    // watch's time and energy, however far the two lengths differ.
    const { pairs, rest: incoming } = pairWithGym(stored, all)
    const measured = new Map<number, Partial<Doc<'workouts'>>>()
    for (const pair of pairs) {
      const gym = stored[pair.logged]
      if (gym === undefined) {
        continue
      }
      const device =
        from === 'garmin' ? devices.get(pair.incoming.id) : undefined
      const change = {
        minutes: pair.incoming.minutes,
        energyKj: pair.incoming.energyKj,
        fromHealth: true,
        ...(from === 'garmin' ? { fromGarmin: true } : {}),
        ...(device === undefined ? {} : { garminDevice: device }),
      }
      await ctx.db.patch(gym._id, change)
      measured.set(pair.logged, change)
    }
    const logged = stored.map((workout, index) => ({
      ...workout,
      ...measured.get(index),
    }))
    const seen = await ctx.db
      .query('healthImports')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profileId).eq('day', day),
      )
      .take(50)
    // Only sessions the person logged can stand for an imported one, and
    // each only once: those that matched in an earlier sync are spent.
    // Counted before this sync's pairs, as `seen` is.
    const before = stored.filter((workout) => workout.fromHealth === true)
    const spent = Math.max(0, seen.length - before.length)
    const imported = logged.filter((workout) => workout.fromHealth === true)
    // A gym session pairs only with strength training, above, so a run
    // the same day never stands in for it.
    const own = logged
      .filter((workout) => workout.fromHealth !== true && workout.gym !== true)
      .slice(spent)
    // A session both Apple Health and Garmin recorded is one session too.
    const otherSource = imported.filter(
      (workout) => (workout.fromGarmin === true) !== (from === 'garmin'),
    )
    const twins = [...own, ...otherSource]
    for (const workout of workoutsToAdd(twins, incoming)) {
      const device = from === 'garmin' ? devices.get(workout.id) : undefined
      await ctx.db.insert('workouts', {
        profileId,
        day,
        description: workout.description,
        minutes: workout.minutes,
        energyKj: workout.energyKj,
        fromHealth: true,
        ...(from === 'garmin' ? { fromGarmin: true } : {}),
        ...(device === undefined ? {} : { garminDevice: device }),
      })
      await tickPlannedTwin(ctx, profileId, day, workout.description)
    }
    for (const workout of all) {
      await ctx.db.insert('healthImports', {
        profileId,
        day,
        healthId: workout.id,
      })
    }
    await refreshDay(ctx, profileId, day)
  }
}

/**
 * Weigh-ins, oldest first so the profile ends on the newest. A day that
 * already has a weight is left as it is.
 */
export async function storeWeights(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
  weights: readonly { day: string; kg: number }[],
): Promise<void> {
  const oldestFirst = [...weights]
  oldestFirst.sort((a, b) => a.day.localeCompare(b.day))
  for (const { day, kg } of oldestFirst) {
    if (!(kg >= LIMITS.weightKg.min) || !(kg <= LIMITS.weightKg.max)) {
      continue
    }
    const sameDay = await ctx.db
      .query('weights')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profileId).eq('day', day),
      )
      .first()
    if (sameDay === null) {
      const current = await ctx.db.get(profileId)
      if (current !== null) {
        await recordWeight(ctx, current, day, Math.round(kg * 10) / 10)
      }
    }
  }
}
