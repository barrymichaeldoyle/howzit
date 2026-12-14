import { rangeAround, type EnergyRange } from './dayTarget'
import { kcalToKj, kjToKcal, type EnergyUnit } from './energy'
import {
  aimOf,
  ageIn,
  type Activity,
  type Aim,
  type Details,
  isUnderweight,
  STAGE_REASON,
} from './person'

export type Targets = { energyKj: number; proteinG: number }

// Standard activity factors applied to resting energy.
const ACTIVITY_FACTOR: Record<Activity, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
}

// A modest deficit or surplus. The coach never goes more aggressive.
const WEIGHT_FACTOR: Record<Aim['weight'], number> = {
  down: 0.85,
  same: 1,
  up: 1.1,
}
// A smaller deficit when there is an event to fuel.
const DOWN_WITH_EVENT_FACTOR = 0.9

const PROTEIN_G_PER_KG: Record<Aim['weight'], number> = {
  down: 1.6,
  same: 1.2,
  up: 1.4,
}
// Building muscle wants more, and most of all in a deficit, where protein
// is what keeps the loss from coming out of muscle.
const MUSCLE_PROTEIN_G_PER_KG: Record<Aim['weight'], number> = {
  down: 2,
  same: 1.8,
  up: 1.6,
}
// Endurance training wants more than holding steady does.
const EVENT_PROTEIN_G_PER_KG = 1.4

function energyFactor(aim: Aim): number {
  return aim.weight === 'down' && aim.event
    ? DOWN_WITH_EVENT_FACTOR
    : WEIGHT_FACTOR[aim.weight]
}

function proteinPerKg(aim: Aim): number {
  return Math.max(
    PROTEIN_G_PER_KG[aim.weight],
    aim.muscle ? MUSCLE_PROTEIN_G_PER_KG[aim.weight] : 0,
    aim.event ? EVENT_PROTEIN_G_PER_KG : 0,
  )
}

// Extra daily energy, in kJ. Pregnancy needs vary by trimester, so this is
// a middle figure.
const PREGNANCY_EXTRA_KJ = 1200
const BREASTFEEDING_EXTRA_KJ = 1700
// The most weight loss asked of someone breastfeeding or recently pregnant.
const GENTLE_LOSE_FACTOR = 0.9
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
export function computeTargets(
  details: Details,
  year: number,
  unit: EnergyUnit = 'kJ',
): Targets {
  const aim = aimOf(details)
  const resting = restingEnergyKj(details, year)
  const maintenance = resting * ACTIVITY_FACTOR[details.activity]

  let energyKj: number
  if (details.lifeStage === 'pregnant') {
    // No deficit and no surplus target in pregnancy, whatever the goal.
    energyKj = maintenance + PREGNANCY_EXTRA_KJ
  } else {
    const losing = aim.weight === 'down'
    const factor =
      losing && isUnderweight(details)
        ? // Nobody below the healthy range is given a deficit.
          1
        : losing && details.lifeStage !== 'none'
          ? GENTLE_LOSE_FACTOR
          : energyFactor(aim)
    const extra =
      details.lifeStage === 'breastfeeding' ? BREASTFEEDING_EXTRA_KJ : 0
    energyKj = (maintenance + extra) * factor
  }
  energyKj = Math.max(energyKj, resting, FLOOR_KJ[details.sex])

  // Protein scales with lean mass more than total mass, so weight above a
  // BMI of 30 is not counted.
  const metres = details.heightCm / 100
  const referenceKg = Math.min(details.weightKg, 30 * metres * metres)
  const perKg =
    details.lifeStage === 'none'
      ? proteinPerKg(aim)
      : Math.max(proteinPerKg(aim), CARE_PROTEIN_G_PER_KG)

  return {
    energyKj: roundEnergy(energyKj, unit),
    proteinG: Math.round((referenceKg * perKg) / 5) * 5,
  }
}

/**
 * An estimate rounded to the nearest hundred in the unit the person reads,
 * since 2629 kcal claims a precision the equations do not have.
 */
function roundEnergy(kj: number, unit: EnergyUnit): number {
  return unit === 'kJ'
    ? Math.round(kj / 100) * 100
    : Math.round(kcalToKj(Math.round(kjToKcal(kj) / 100) * 100))
}

// Rounding to a hundred Calories can land a target just under a floor
// worked out in kilojoules. That much is rounding, not a deficit.
const ROUNDING_SLACK_KJ = kcalToKj(50)

// Targets set by hand must still be plausible daily figures.
const TARGET_LIMITS = {
  energyKj: { min: 4000, max: 25_000 },
  proteinG: { min: 20, max: 400 },
} as const

/**
 * The lowest energy target a person may set by hand. In pregnancy that is
 * the computed target, so nobody can set a deficit. While breastfeeding or
 * soon after a pregnancy it is the gentle deficit `computeTargets` allows.
 */
export function energyFloorKj(details: Details, year: number): number {
  if (details.lifeStage === 'none') {
    return FLOOR_KJ[details.sex]
  }
  return computeTargets({ ...details, goal: 'lose', focus: [] }, year).energyKj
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
    if (targets.energyKj < floor - ROUNDING_SLACK_KJ) {
      return details.lifeStage === 'none'
        ? `Energy target must be at least ${floor} kJ. Going lower needs a doctor or dietitian`
        : `Energy target must be at least ${floor} kJ ${STAGE_REASON[details.lifeStage]}`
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

/**
 * A protein target as the band it really is: 5 g either side. The rings
 * still count towards the middle, since they need one number.
 */
export function proteinRange(proteinG: number): { min: number; max: number } {
  return { min: Math.max(0, proteinG - 5), max: proteinG + 5 }
}

/**
 * The lowest energy any single day is set to: the floor for hand-set
 * targets or resting energy, whichever is higher. A rest day stops here.
 */
export function lowestDayKj(details: Details, year: number): number {
  return Math.max(energyFloorKj(details, year), restingEnergyKj(details, year))
}

/**
 * The average energy target as the range it really is. Each day's own
 * range sits above or below this one with training, see `dayTarget.ts`.
 */
export function averageRange(
  averageKj: number,
  unit: EnergyUnit,
  details: Details | null,
  year: number,
): EnergyRange {
  return rangeAround(
    averageKj,
    unit,
    details === null ? undefined : lowestDayKj(details, year),
  )
}
