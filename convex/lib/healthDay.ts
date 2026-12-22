import type { Id } from '../_generated/dataModel'
import type { QueryCtx } from '../_generated/server'
import { shiftDay } from './day'
import { usualHealth, type HealthFigures } from './health'

export type HealthSource = 'Apple Health' | 'Garmin'

/**
 * A day's figures from Apple Health and Garmin together, or null when
 * neither has any. Garmin's win where both have one, since the watch
 * measured them, and the sources say where the figures came from. Sleep
 * is taken whole from one source, never field by field.
 */
export async function healthOn(
  ctx: QueryCtx,
  profileId: Id<'profiles'>,
  day: string,
): Promise<{ figures: HealthFigures; sources: HealthSource[] } | null> {
  const apple = await ctx.db
    .query('healthDays')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .unique()
  const garmin = await ctx.db
    .query('garminDays')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .unique()
  const figures: HealthFigures = {}
  const sources: HealthSource[] = []
  for (const [row, source] of [
    [apple, 'Apple Health'],
    [garmin, 'Garmin'],
  ] as const) {
    if (row === null) {
      continue
    }
    const { _id, _creationTime, profileId: _owner, day: _day, ...own } = row
    const kept = Object.entries(own).filter(([, value]) => value !== undefined)
    if (kept.length > 0) {
      Object.assign(figures, Object.fromEntries(kept))
      sources.push(source)
    }
  }
  // The night travels with its total, both from one source, so a Garmin
  // total never sits beside Apple Health's bed time or wake-ups.
  const sleeper = [garmin, apple].find(
    (row) => row?.sleepMinutes !== undefined || row?.night !== undefined,
  )
  if (sleeper !== undefined && sleeper !== null) {
    delete figures.sleepMinutes
    delete figures.night
    if (sleeper.sleepMinutes !== undefined) {
      figures.sleepMinutes = sleeper.sleepMinutes
    }
    if (sleeper.night !== undefined) {
      figures.night = sleeper.night
    }
  }
  return sources.length === 0 ? null : { figures, sources }
}

// The nights before a day that make up the person's usual.
const USUAL_DAYS = 7

/** What Apple Health and Garmin gave for each of `days` that has anything. */
export async function healthFor(
  ctx: QueryCtx,
  profileId: Id<'profiles'>,
  days: string[],
) {
  const found = []
  for (const day of days) {
    const health = await healthOn(ctx, profileId, day)
    if (health !== null) {
      found.push({ day, ...health.figures })
    }
  }
  return found
}

/** The person's usual figures over the nights before `day`. */
export async function usualBefore(
  ctx: QueryCtx,
  profileId: Id<'profiles'>,
  day: string,
) {
  return usualHealth(
    await healthFor(
      ctx,
      profileId,
      Array.from({ length: USUAL_DAYS }, (_, back) => shiftDay(day, -1 - back)),
    ),
  )
}
