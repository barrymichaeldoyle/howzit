import type { Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import { liftText } from './coach'

export const MAX_LIFTS_PER_DAY = 40

export type LiftInput = { exercise: string; weightKg: number; reps: number[] }

/**
 * Saves one exercise for a day. The same exercise again that day replaces
 * the first, so a correction or a finished gym session never doubles up.
 * Returns what happened, in words the coach can pass on.
 */
export async function saveLift(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
  day: string,
  { exercise, weightKg, reps }: LiftInput,
): Promise<string> {
  const today = await ctx.db
    .query('lifts')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .take(MAX_LIFTS_PER_DAY)
  const same = today.find(
    (lift) => lift.exercise.toLowerCase() === exercise.toLowerCase(),
  )
  if (same !== undefined) {
    await ctx.db.patch(same._id, { exercise, weightKg, reps })
    return `Replaced. ${exercise} now reads ${liftText({ weightKg, reps })}.`
  }
  if (today.length >= MAX_LIFTS_PER_DAY) {
    return `Not saved. ${day} already has ${MAX_LIFTS_PER_DAY} exercises.`
  }
  await ctx.db.insert('lifts', { profileId, day, exercise, weightKg, reps })
  return `Saved: ${exercise}, ${liftText({ weightKg, reps })}.`
}
