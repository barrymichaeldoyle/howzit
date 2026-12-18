import type { Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import { liftText } from './coach'

export const MAX_LIFTS_PER_DAY = 40

export type LiftInput = {
  exercise: string
  weightKg: number
  reps: number[]
  setWeightsKg?: number[]
  timed?: boolean
}

/**
 * Saves one exercise for a day. The same exercise again that day replaces
 * the first, so a correction or a finished gym session never doubles up.
 * Returns what happened, in words the coach can pass on.
 */
export async function saveLift(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
  day: string,
  lift: LiftInput,
): Promise<string> {
  const today = await ctx.db
    .query('lifts')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .take(MAX_LIFTS_PER_DAY)
  const same = today.find(
    (saved) => saved.exercise.toLowerCase() === lift.exercise.toLowerCase(),
  )
  if (same !== undefined) {
    // replace, not patch, so a correction back to one weight drops the old
    // per-set weights.
    await ctx.db.replace(same._id, { profileId, day, ...lift })
    return `Replaced. ${lift.exercise} now reads ${liftText(lift)}.`
  }
  if (today.length >= MAX_LIFTS_PER_DAY) {
    return `Not saved. ${day} already has ${MAX_LIFTS_PER_DAY} exercises.`
  }
  await ctx.db.insert('lifts', { profileId, day, ...lift })
  return `Saved: ${lift.exercise}, ${liftText(lift)}.`
}
