import type { Id } from '../_generated/dataModel'
import type { QueryCtx } from '../_generated/server'
import type { HealthFigures } from './health'

export type HealthSource = 'Apple Health' | 'Garmin'

/**
 * A day's figures from Apple Health and Garmin together, or null when
 * neither has any. Garmin's win where both have one, since the watch
 * measured them, and the sources say where the figures came from.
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
  return sources.length === 0 ? null : { figures, sources }
}
