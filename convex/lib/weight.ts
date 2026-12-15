import { v, type Infer } from 'convex/values'
import { cmToFeetInches, kgToLb, lbToKg } from './person'

export const weightUnit = v.union(v.literal('kg'), v.literal('lb'))
export type WeightUnit = Infer<typeof weightUnit>

/**
 * Weight is stored in kilograms and converted only for display. Profiles
 * from before the choice existed have no unit and read in kilograms, as they
 * always did.
 */
export function unitOf(
  profile: { weightUnit?: WeightUnit } | null | undefined,
) {
  return profile?.weightUnit ?? 'kg'
}

/** A body weight in the person's unit, to one decimal place. */
export function bodyWeight(kg: number, unit: WeightUnit): number {
  return Math.round((unit === 'lb' ? kgToLb(kg) : kg) * 10) / 10
}

/** "72.4 kg" or "159.6 lb". */
export function bodyWeightText(kg: number, unit: WeightUnit): string {
  return `${bodyWeight(kg, unit)} ${unit}`
}

/**
 * A weight on a bar or machine. Kilograms keep two decimals, so 1.25 kg
 * plates show. Pounds round to the half pound, which is finer than any
 * plate, so 135 lb told to the coach reads back as 135 lb and not 134.99.
 */
export function liftWeight(kg: number, unit: WeightUnit): number {
  return unit === 'lb'
    ? Math.round(kgToLb(kg) * 2) / 2
    : Math.round(kg * 100) / 100
}

/** A typed weight in the person's unit, as kilograms. */
export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'lb' ? lbToKg(value) : value
}

/**
 * Height to go with the weight unit: feet and inches beside pounds, since
 * the places that weigh in pounds measure people in feet.
 */
export function heightText(cm: number, unit: WeightUnit): string {
  if (unit === 'kg') {
    return `${Math.round(cm)} cm`
  }
  const { feet, inches } = cmToFeetInches(cm)
  return `${feet} ft ${inches} in`
}
