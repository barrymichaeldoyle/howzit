import { exerciseFor } from './exercises'
import { kcalToKj } from './energy'

// Rough effort of each kind of session, in METs from the Compendium of
// Physical Activities: how many times the resting burn it takes.
const CARDIO_MET: Record<string, number> = {
  'rowing-machine': 7,
  treadmill: 6,
  bike: 7,
  'cross-trainer': 5,
  'stair-climber': 9,
  'ski-erg': 7,
  skipping: 11,
}
const OTHER_CARDIO_MET = 6
// Weights with rests between sets, the moderate figure.
const STRENGTH_MET = 3.5
// Used when no weigh-in is on file.
const DEFAULT_WEIGHT_KG = 75

/** How hard a piece of cardio is, in METs, from its name. */
export function cardioMet(name: string): number {
  const id = exerciseFor(name)?.id
  return (id === undefined ? undefined : CARDIO_MET[id]) ?? OTHER_CARDIO_MET
}

/**
 * Energy burned over some minutes at a MET. A MET is about 1 kcal per
 * kilogram of body weight an hour, and this counts all of it, as a
 * watch's total for a session does.
 */
export function sessionEnergyKj(
  minutes: number,
  met: number,
  weightKg: number | undefined,
): number {
  const kcal = met * (weightKg ?? DEFAULT_WEIGHT_KG) * (minutes / 60)
  return Math.round(kcalToKj(kcal))
}

/** Energy for a strength session of some minutes. */
export function strengthEnergyKj(
  minutes: number,
  weightKg: number | undefined,
): number {
  return sessionEnergyKj(minutes, STRENGTH_MET, weightKg)
}
