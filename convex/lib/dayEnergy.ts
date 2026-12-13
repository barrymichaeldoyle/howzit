import type { Doc, Id } from '../_generated/dataModel'
import type { QueryCtx } from '../_generated/server'
import { dayLoad, dayTarget, type DayLoad, type DayTarget } from './dayTarget'
import { currentYear, detailsOf } from './records'
import { lowestDayKj } from './targets'

/**
 * What kind of day it is for training: what is logged, plus any session
 * still planned. A plan that was ticked off is already in the log.
 */
export async function loadOn(
  ctx: QueryCtx,
  profileId: Id<'profiles'>,
  day: string,
): Promise<DayLoad> {
  const workouts = await ctx.db
    .query('workouts')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .take(50)
  const plans = await ctx.db
    .query('plans')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .take(50)
  const ahead = plans.filter(
    (plan) => plan.kind === 'workout' && plan.doneAt === undefined,
  )
  let minutes = 0
  for (const session of [...workouts, ...ahead]) {
    minutes += session.minutes
  }
  return dayLoad(workouts.length + ahead.length, minutes)
}

/** The day's energy target for a person, or null before targets are set. */
export function dayTargetOf(
  profile: Doc<'profiles'>,
  load: DayLoad,
): DayTarget | null {
  if (profile.targetEnergyKj === undefined) {
    return null
  }
  const details = detailsOf(profile)
  const year = currentYear()
  return dayTarget({
    averageKj: profile.targetEnergyKj,
    load,
    unit: profile.energyUnit,
    floorKj: details === null ? undefined : lowestDayKj(details, year),
    steady: details !== null && details.lifeStage !== 'none',
  })
}
