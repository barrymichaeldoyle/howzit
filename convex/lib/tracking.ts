import { v, type Infer } from 'convex/values'

/**
 * The finer things a person chooses to see on Today, past energy and
 * protein. Some people find more figures motivating, others find them a
 * chore, so each is a choice.
 */
export const tracking = v.object({
  fibre: v.boolean(),
  satFat: v.boolean(),
  water: v.boolean(),
})
export type Tracking = Infer<typeof tracking>

// Fibre and saturated fat were shown to everyone before this was a
// choice, so profiles from then keep seeing them.
const EARLIER: Tracking = { fibre: true, satFat: true, water: false }

// New people start with energy and protein alone and add more if they like.
export const STARTING: Tracking = { fibre: false, satFat: false, water: false }

export function trackingOf(profile: { tracking?: Tracking }): Tracking {
  return profile.tracking ?? EARLIER
}

// A glass, the amount the quick button adds.
export const GLASS_ML = 250
// A general daily aim for water from drinks, about eight glasses.
export const WATER_TARGET_ML = 2000

/** Water as the Today screen counts it, such as "3 of 8 glasses". */
export function glassesOf(ml: number): string {
  const glasses = Math.round((ml / GLASS_ML) * 2) / 2
  const aim = WATER_TARGET_ML / GLASS_ML
  return `${glasses} of ${aim} glasses`
}
const MIN_DRINK_ML = 10
const MAX_DRINK_ML = 3000
// More drinks than anyone has in a day, to bound what a day reads.
export const MAX_DRINKS_PER_DAY = 100

export function isDrinkMl(ml: number): boolean {
  return Number.isFinite(ml) && ml >= MIN_DRINK_ML && ml <= MAX_DRINK_ML
}
