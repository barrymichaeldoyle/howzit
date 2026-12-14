import type { Doc } from '../_generated/dataModel'
import type { QueryCtx } from '../_generated/server'
import { daysBetween, localDay, shiftDay } from './day'
import {
  dayTarget,
  USUAL_DAYS,
  usualCreditKj,
  type DayTarget,
  type Session,
} from './dayTarget'
import { currentYear, detailsOf } from './records'
import { lowestDayKj } from './targets'

export type Training = {
  // Logged on the day, plus any session still planned for it.
  sessions: Session[]
  // What training has added per day over the weeks before, in kilojoules.
  usualKj: number
}

/**
 * The training a day's target is built from: what is logged on it, any
 * session still planned, and how much the person has trained in the weeks
 * before. A plan that was ticked off is already in the log.
 */
export async function trainingOn(
  ctx: QueryCtx,
  profile: Doc<'profiles'>,
  day: string,
): Promise<Training> {
  const workouts = await ctx.db
    .query('workouts')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profile._id).eq('day', day),
    )
    .take(50)
  const plans = await ctx.db
    .query('plans')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profile._id).eq('day', day),
    )
    .take(50)
  const ahead = plans.filter(
    (plan) => plan.kind === 'workout' && plan.doneAt === undefined,
  )
  // Someone in their first weeks is measured over the days they have had,
  // so one early session is not spread thin over a month. Never under a
  // week, which would make one session swing every other day.
  const since =
    profile.onboardedAt === undefined
      ? USUAL_DAYS
      : daysBetween(localDay(new Date(profile.onboardedAt)), day)
  const span = Math.min(Math.max(since, 7), USUAL_DAYS)
  const before = await ctx.db
    .query('workouts')
    .withIndex('by_profile_and_day', (q) =>
      q
        .eq('profileId', profile._id)
        .gte('day', shiftDay(day, -span))
        .lt('day', day),
    )
    .take(400)
  const byDay = new Map<string, Session[]>()
  for (const workout of before) {
    byDay.set(workout.day, [...(byDay.get(workout.day) ?? []), workout])
  }
  return {
    sessions: [...workouts, ...ahead],
    usualKj:
      profile.targetEnergyKj === undefined
        ? 0
        : usualCreditKj([...byDay.values()], span, {
            averageKj: profile.targetEnergyKj,
            weightKg: profile.weightKg,
          }),
  }
}

/** The day's energy target for a person, or null before targets are set. */
export function dayTargetOf(
  profile: Doc<'profiles'>,
  training: Training,
): DayTarget | null {
  if (profile.targetEnergyKj === undefined) {
    return null
  }
  const details = detailsOf(profile)
  const year = currentYear()
  return dayTarget({
    averageKj: profile.targetEnergyKj,
    sessions: training.sessions,
    usualKj: training.usualKj,
    unit: profile.energyUnit,
    weightKg: profile.weightKg,
    floorKj: details === null ? undefined : lowestDayKj(details, year),
    steady: details !== null && details.lifeStage !== 'none',
  })
}
