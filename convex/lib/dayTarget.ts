import { kcalToKj, kjToKcal, type EnergyUnit } from './energy'

// The energy target for one day. The figure on the profile is an average
// across the week, worked out with the person's activity level built in.
// A day with training sits a little above it and a rest day a little below,
// so the week still lands near the average. The person sees a range around
// the day's figure, and the same range earns the energy win.

/** How far either side of the day's figure still counts as on target. */
export const ENERGY_BAND = 0.1
/** How far a training day sits above the average, and a rest day below. */
export const DAY_SHIFT = 0.05
/** How far a day with a long session sits above the average. */
export const LONG_DAY_SHIFT = 0.1
/** Minutes of training in a day from which it counts as a long session. */
export const LONG_SESSION_MINUTES = 90

export type DayLoad = 'rest' | 'training' | 'long'

/** What kind of day it is, from the training logged or still planned. */
export function dayLoad(sessions: number, minutes: number): DayLoad {
  if (sessions <= 0) {
    return 'rest'
  }
  return minutes >= LONG_SESSION_MINUTES ? 'long' : 'training'
}

const SHIFT: Record<DayLoad, number> = {
  rest: -DAY_SHIFT,
  training: DAY_SHIFT,
  long: LONG_DAY_SHIFT,
}

export type DayTargetInput = {
  // The average daily target on the profile.
  averageKj: number
  load: DayLoad
  unit: EnergyUnit
  // The lowest a day may go: the safety floor or resting energy, whichever
  // is higher. Undefined when the person's details are not known.
  floorKj?: number | undefined
  // Set while pregnant, breastfeeding or recently pregnant. A rest day is
  // then never lowered.
  steady?: boolean
}

export type DayTarget = {
  load: DayLoad
  // The day's figure, which the ring counts towards.
  energyKj: number
  // The range that counts as on target, rounded in the person's unit.
  minKj: number
  maxKj: number
}

/** Rounds to the nearest 50 Calories or 100 kJ, and returns kilojoules. */
function roundRange(kj: number, unit: EnergyUnit): number {
  return unit === 'kJ'
    ? Math.round(kj / 100) * 100
    : kcalToKj(Math.round(kjToKcal(kj) / 50) * 50)
}

export type EnergyRange = { minKj: number; maxKj: number }

/**
 * The range around a figure that counts as on target, rounded in the
 * person's unit. It never reaches below `floorKj`, so the low end is not
 * an invitation to go under what is safe.
 */
export function rangeAround(
  energyKj: number,
  unit: EnergyUnit,
  floorKj?: number | undefined,
): EnergyRange {
  const low = roundRange(energyKj * (1 - ENERGY_BAND), unit)
  return {
    minKj:
      floorKj === undefined
        ? low
        : Math.max(low, roundRange(Math.min(energyKj, floorKj), unit)),
    maxKj: roundRange(energyKj * (1 + ENERGY_BAND), unit),
  }
}

/**
 * The day's energy target and the range around it. A rest day is lowered
 * only as far as the floor, and not at all when the average is already at
 * or under it, when `steady` is set, or when the floor is not known.
 */
export function dayTarget({
  averageKj,
  load,
  unit,
  floorKj,
  steady = false,
}: DayTargetInput): DayTarget {
  const shifted = averageKj * (1 + SHIFT[load])
  const lowered = load === 'rest'
  const energyKj =
    lowered && (steady || floorKj === undefined)
      ? averageKj
      : lowered
        ? Math.max(shifted, Math.min(averageKj, floorKj ?? averageKj))
        : shifted
  return {
    load,
    energyKj: Math.round(energyKj),
    ...rangeAround(energyKj, unit, floorKj),
  }
}

/** "2350 to 2850 kcal", for a range held in kilojoules. */
export function rangeText(range: EnergyRange, unit: EnergyUnit): string {
  const show = (kj: number) => Math.round(unit === 'kJ' ? kj : kjToKcal(kj))
  return `${show(range.minKj)} to ${show(range.maxKj)} ${unit}`
}

export const LOAD_TEXT: Record<DayLoad, string> = {
  rest: 'Rest day',
  training: 'Training day',
  long: 'Long session day',
}
