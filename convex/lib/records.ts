import type { Doc, Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import type { Details, LifeStage } from './person'
import { refreshDay } from './stats'
import type { EnergyUnit } from './energy'
import { computeTargets, type Targets } from './targets'

/** The details targets are computed from, or null before onboarding. */
export function detailsOf(profile: Doc<'profiles'>): Details | null {
  const {
    sex,
    birthYear,
    heightCm,
    weightKg,
    activity,
    goal,
    focus,
    lifeStage,
  } = profile
  if (
    sex === undefined ||
    birthYear === undefined ||
    heightCm === undefined ||
    weightKg === undefined ||
    activity === undefined ||
    goal === undefined ||
    lifeStage === undefined
  ) {
    return null
  }
  return {
    sex,
    birthYear,
    heightCm,
    weightKg,
    activity,
    goal,
    ...(focus === undefined ? {} : { focus }),
    lifeStage,
  }
}

/**
 * The field that dates a life stage, for a patch. Empty when the stage is
 * unchanged, so the day it began is kept.
 */
export function stageSince(
  profile: Doc<'profiles'>,
  stage: LifeStage,
  day: string,
): { lifeStageSince?: string | undefined } {
  if (stage === (profile.lifeStage ?? 'none')) {
    return {}
  }
  return { lifeStageSince: stage === 'none' ? undefined : day }
}

export function currentYear(): number {
  return new Date().getUTCFullYear()
}

export function targetsFor(details: Details, unit: EnergyUnit): Targets {
  return computeTargets(details, currentYear(), unit)
}

/**
 * Stores a weigh-in, one per day. When it is the newest one, the profile's
 * weight follows it, and so do the targets unless they were set by hand.
 */
export async function recordWeight(
  ctx: MutationCtx,
  profile: Doc<'profiles'>,
  day: string,
  kg: number,
): Promise<Id<'weights'>> {
  const sameDay = await ctx.db
    .query('weights')
    .withIndex('by_profile_and_day', (q) =>
      q.eq('profileId', profile._id).eq('day', day),
    )
    .unique()
  const weightId =
    sameDay === null
      ? await ctx.db.insert('weights', { profileId: profile._id, day, kg })
      : sameDay._id
  if (sameDay !== null) {
    await ctx.db.patch(sameDay._id, { kg })
  }
  await refreshDay(ctx, profile._id, day)

  const newest = await ctx.db
    .query('weights')
    .withIndex('by_profile_and_day', (q) => q.eq('profileId', profile._id))
    .order('desc')
    .first()
  if (newest === null || newest.day !== day) {
    return weightId
  }
  const details = detailsOf({ ...profile, weightKg: kg })
  if (details === null || profile.targetsCustom === true) {
    await ctx.db.patch(profile._id, { weightKg: kg })
    return weightId
  }
  const targets = targetsFor(details, profile.energyUnit)
  await ctx.db.patch(profile._id, {
    weightKg: kg,
    targetEnergyKj: targets.energyKj,
    targetProteinG: targets.proteinG,
  })
  return weightId
}
