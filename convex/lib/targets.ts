import { kcalToKj } from './energy'
import { ageIn, type Activity, type Details, type Goal } from './person'

export type Targets = { energyKj: number; proteinG: number }

// Standard activity factors applied to resting energy.
const ACTIVITY_FACTOR: Record<Activity, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
}

// A modest deficit or surplus. The coach never goes more aggressive.
const GOAL_FACTOR: Record<Goal, number> = {
  lose: 0.85,
  maintain: 1,
  gain: 1.1,
  // Fuel the training. The coach adds more on long days.
  train: 1,
}

const PROTEIN_G_PER_KG: Record<Goal, number> = {
  lose: 1.6,
  maintain: 1.2,
  gain: 1.6,
  // Endurance training wants more than holding steady does.
  train: 1.4,
}

// Extra daily energy, in kJ. Pregnancy needs vary by trimester, so this is
// a middle figure.
const PREGNANCY_EXTRA_KJ = 1200
const BREASTFEEDING_EXTRA_KJ = 1700
const BREASTFEEDING_LOSE_FACTOR = 0.9
const CARE_PROTEIN_G_PER_KG = 1.3

// Common lower bounds for unsupervised eating: 1200 and 1500 kcal.
const FLOOR_KJ = { female: 5000, unspecified: 5000, male: 6300 } as const

const SEX_OFFSET_KCAL = { female: -161, unspecified: -78, male: 5 } as const

/** Resting energy by the Mifflin-St Jeor equation, in kJ. */
export function restingEnergyKj(details: Details, year: number): number {
  const kcal =
    10 * details.weightKg +
    6.25 * details.heightCm -
    5 * ageIn(year, details.birthYear) +
    SEX_OFFSET_KCAL[details.sex]
  return kcalToKj(kcal)
}

/**
 * Starting daily targets from a person's details. An estimate from population
 * equations, not a prescription: the coach or the person can override it.
 */
export function computeTargets(details: Details, year: number): Targets {
  const resting = restingEnergyKj(details, year)
  const maintenance = resting * ACTIVITY_FACTOR[details.activity]

  let energyKj: number
  if (details.lifeStage === 'pregnant') {
    // No deficit and no surplus target in pregnancy, whatever the goal.
    energyKj = maintenance + PREGNANCY_EXTRA_KJ
  } else if (details.lifeStage === 'breastfeeding') {
    const factor =
      details.goal === 'lose'
        ? BREASTFEEDING_LOSE_FACTOR
        : GOAL_FACTOR[details.goal]
    energyKj = (maintenance + BREASTFEEDING_EXTRA_KJ) * factor
  } else {
    energyKj = maintenance * GOAL_FACTOR[details.goal]
  }
  energyKj = Math.max(energyKj, resting, FLOOR_KJ[details.sex])

  // Protein scales with lean mass more than total mass, so weight above a
  // BMI of 30 is not counted.
  const metres = details.heightCm / 100
  const referenceKg = Math.min(details.weightKg, 30 * metres * metres)
  const perKg =
    details.lifeStage === 'none'
      ? PROTEIN_G_PER_KG[details.goal]
      : Math.max(PROTEIN_G_PER_KG[details.goal], CARE_PROTEIN_G_PER_KG)

  return {
    energyKj: Math.round(energyKj / 100) * 100,
    proteinG: Math.round((referenceKg * perKg) / 5) * 5,
  }
}

// Targets set by hand must still be plausible daily figures.
const TARGET_LIMITS = {
  energyKj: { min: 4000, max: 25_000 },
  proteinG: { min: 20, max: 400 },
} as const

/**
 * The lowest energy target a person may set by hand. In pregnancy that is
 * the computed target, so nobody can set a deficit. While breastfeeding it
 * is the gentle deficit `computeTargets` allows.
 */
export function energyFloorKj(details: Details, year: number): number {
  if (details.lifeStage === 'none') {
    return FLOOR_KJ[details.sex]
  }
  return computeTargets({ ...details, goal: 'lose' }, year).energyKj
}

/**
 * What is wrong with hand-set targets, or null when they are acceptable.
 * Pass the person's details whenever they are known: without them only the
 * broad plausibility limits apply.
 */
export function targetsProblem(
  targets: Targets,
  details: Details | null,
  year: number,
): string | null {
  const { energyKj, proteinG } = TARGET_LIMITS
  if (
    !(targets.energyKj >= energyKj.min) ||
    !(targets.energyKj <= energyKj.max)
  ) {
    return `Energy target must be between ${energyKj.min} and ${energyKj.max} kJ`
  }
  if (details !== null) {
    const floor = energyFloorKj(details, year)
    if (targets.energyKj < floor) {
      return details.lifeStage === 'none'
        ? `Energy target must be at least ${floor} kJ. Going lower needs a doctor or dietitian`
        : `Energy target must be at least ${floor} kJ while ${details.lifeStage}`
    }
  }
  if (
    !(targets.proteinG >= proteinG.min) ||
    !(targets.proteinG <= proteinG.max)
  ) {
    return `Protein target must be between ${proteinG.min} and ${proteinG.max} g`
  }
  return null
}
