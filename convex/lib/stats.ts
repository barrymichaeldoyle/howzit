import type { Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import { queueWidgetPush } from '../widgetPush'
import { dayTargetOf, trainingOn } from './dayEnergy'

/**
 * Rebuilds the one-row summary of a day from what is logged on it. Call it
 * after every write to `entries`, `workouts` or `weights`, and after a plan
 * is added or removed, for each day the write touched. The game layer reads these rows and nothing else.
 */
export async function refreshDay(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
  day: string,
): Promise<void> {
  const profile = await ctx.db.get(profileId)
  const existing = await ctx.db
    .query('dayStats')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .unique()
  const entries = await ctx.db
    .query('entries')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .take(200)
  const workouts = await ctx.db
    .query('workouts')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .take(50)
  const weight = await ctx.db
    .query('weights')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profileId).eq('day', day),
    )
    .first()
  const weighed = weight !== null

  if (
    profile === null ||
    (entries.length === 0 && workouts.length === 0 && !weighed)
  ) {
    if (existing !== null) {
      await ctx.db.delete(existing._id)
      await queueWidgetPush(ctx, profileId, day)
    }
    return
  }

  let energyKj = 0
  let proteinG = 0
  for (const entry of entries) {
    energyKj += entry.energyKj
    proteinG += entry.proteinG
  }
  let minutes = 0
  for (const workout of workouts) {
    minutes += workout.minutes
  }
  // The day's own target and range, which is what the energy win uses.
  const target = dayTargetOf(profile, await trainingOn(ctx, profile, day))
  const stat = {
    profileId,
    day,
    energyKj,
    proteinG,
    entries: entries.length,
    workouts: workouts.length,
    minutes,
    weighed,
    ...(target === null
      ? {}
      : {
          targetEnergyKj: target.energyKj,
          energyMinKj: target.minKj,
          energyMaxKj: target.maxKj,
        }),
    ...(profile.targetProteinG === undefined
      ? {}
      : { targetProteinG: profile.targetProteinG }),
  }
  if (existing === null) {
    await ctx.db.insert('dayStats', stat)
  } else {
    await ctx.db.replace(existing._id, stat)
  }
  // Plans do not change the totals but do show on the widgets, so this
  // runs on every refresh rather than only when a figure moved.
  await queueWidgetPush(ctx, profileId, day)
}
