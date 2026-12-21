import { formatEnergy, type EnergyUnit } from '@/convex/lib/energy'
import type { Tracking } from '@/convex/lib/tracking'

type Food = {
  energyKj: number
  proteinG: number
  // Null for food logged before these were estimated. Absent while the
  // server is older than the app.
  fibreG?: number | null
  satFatG?: number | null
  estimate: boolean
}

export function isGrams(value: number | null | undefined): value is number {
  return value !== undefined && value !== null
}

/**
 * What a reply's foods add up to, such as "Together: about 2100 kJ, 45 g
 * protein and 8 g fibre". Fibre and saturated fat join only for someone
 * who tracks them, and only when every food carries the figure, since a
 * total missing one food would read as too low.
 */
export function togetherLine(
  foods: Food[],
  unit: EnergyUnit,
  tracking: Tracking | undefined,
): string {
  const finer = (
    tracked: boolean | undefined,
    figure: (food: Food) => number | null | undefined,
    name: string,
  ) => {
    const grams = foods.map(figure)
    if (tracked !== true || !grams.every(isGrams)) {
      return []
    }
    const total = grams.reduce((sum, value) => sum + value, 0)
    return [`${Math.round(total)} g ${name}`]
  }
  const energyKj = foods.reduce((sum, food) => sum + food.energyKj, 0)
  const proteinG = foods.reduce((sum, food) => sum + food.proteinG, 0)
  const about = foods.some((food) => food.estimate) ? 'about ' : ''
  const parts = [
    `${about}${formatEnergy(energyKj, unit)}`,
    `${Math.round(proteinG)} g protein`,
    ...finer(tracking?.fibre, (food) => food.fibreG, 'fibre'),
    ...finer(tracking?.satFat, (food) => food.satFatG, 'saturated fat'),
  ]
  const last = parts.pop() ?? ''
  const list = parts.length === 0 ? last : `${parts.join(', ')} and ${last}`
  return `Together: ${list}`
}
