import { v, type Infer } from 'convex/values'

export const energyUnit = v.union(v.literal('kJ'), v.literal('kcal'))
export type EnergyUnit = Infer<typeof energyUnit>

// The thermochemical calorie, which is what food labels use.
const KJ_PER_KCAL = 4.184

export function kcalToKj(kcal: number): number {
  return kcal * KJ_PER_KCAL
}

export function kjToKcal(kj: number): number {
  return kj / KJ_PER_KCAL
}

/**
 * Energy is stored in kilojoules, the unit on South African labels, and
 * converted only for display. Rounds to a whole number, since estimates are
 * not accurate enough to justify decimals.
 */
export function formatEnergy(kj: number, unit: EnergyUnit): string {
  return `${energyFigure(kj, unit)} ${unit}`
}

/** The number `formatEnergy` shows, for a place that sets the unit apart. */
export function energyFigure(kj: number, unit: EnergyUnit): string {
  return String(Math.round(inUnit(kj, unit)))
}

/** Kilojoules in the person's unit, unrounded, for sums and bars. */
export function inUnit(kj: number, unit: EnergyUnit): number {
  return unit === 'kJ' ? kj : kjToKcal(kj)
}
