import { formatEnergy, kcalToKj, kjToKcal, type EnergyUnit } from './energy'

// The energy target for one day. The figure on the profile is an average
// across the week, worked out with the person's activity level built in.
// A day with training gets part of what the session burned added to it.
// Every day starts a little under the average to pay for that, by what
// the person's training has added per day over the last few weeks. Someone
// who keeps training the way they have been lands on the average. The
// person sees a range around the day's figure, and the same range earns
// the energy win.

/** How far either side of the day's figure still counts as on target. */
export const ENERGY_BAND = 0.1
/**
 * The share of a session's energy the day gets back. Watches and
 * estimates both tend to run high, so not all of it.
 */
export const BURN_CREDIT = 0.7
/** The most training can add to one day, as a share of the average. */
export const MAX_DAY_CREDIT = 0.4
/** The most a day starts under the average, as a share of it. */
export const MAX_REST_CUT = 0.15
/** A day counts as hard when training adds this share of the average. */
export const HARD_SHARE = 0.15
/** How many days back the usual training is read from. */
export const USUAL_DAYS = 28
/** What a session adds when neither its energy nor its length is known. */
const UNKNOWN_SESSION_SHARE = 0.05
// About four times resting effort over and above rest, a moderate session.
const KJ_PER_KG_MINUTE = 0.28
const TYPICAL_WEIGHT_KG = 75

export type DayLoad = 'rest' | 'training' | 'long'

/** A session as far as the target cares: what it burned and how long. */
export type Session = { energyKj: number; minutes: number }

export type Burner = { averageKj: number; weightKg?: number | undefined }

/**
 * What a day's sessions add to its target. A session with no energy
 * figure is estimated from its length and the person's weight.
 */
export function dayCreditKj(sessions: Session[], person: Burner): number {
  let credit = 0
  for (const { energyKj, minutes } of sessions) {
    if (energyKj > 0) {
      credit += energyKj * BURN_CREDIT
    } else if (minutes > 0) {
      credit +=
        minutes *
        (person.weightKg ?? TYPICAL_WEIGHT_KG) *
        KJ_PER_KG_MINUTE *
        BURN_CREDIT
    } else {
      credit += person.averageKj * UNKNOWN_SESSION_SHARE
    }
  }
  return Math.min(credit, person.averageKj * MAX_DAY_CREDIT)
}

/**
 * What training has added per day lately: the credit of each recent day,
 * spread over `days` days.
 */
export function usualCreditKj(
  recent: Session[][],
  days: number,
  person: Burner,
): number {
  let total = 0
  for (const sessions of recent) {
    total += dayCreditKj(sessions, person)
  }
  return days <= 0 ? 0 : total / days
}

export type DayTargetInput = {
  // The average daily target on the profile.
  averageKj: number
  // Training logged on the day, plus any still planned for it.
  sessions: Session[]
  // What training has added per day lately, see `usualCreditKj`.
  usualKj: number
  unit: EnergyUnit
  weightKg?: number | undefined
  // The lowest a day may start: the safety floor or resting energy,
  // whichever is higher. Undefined when the person's details are not known.
  floorKj?: number | undefined
  // Set while pregnant, breastfeeding or recently pregnant. No day is
  // then lowered.
  steady?: boolean
}

export type DayTarget = {
  load: DayLoad
  // The day's figure, which the ring counts towards.
  energyKj: number
  // The range that counts as on target, rounded in the person's unit.
  minKj: number
  maxKj: number
  // What training added to the day. Zero on a rest day. Missing on
  // targets from before it was worked out this way.
  creditKj?: number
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
 * The day's energy target and the range around it. The day starts under
 * the average by the usual training credit, though never under the floor,
 * and not at all when the average is already at or under the floor, when
 * `steady` is set, or when the floor is not known. Training then adds to it.
 */
export function dayTarget({
  averageKj,
  sessions,
  usualKj,
  unit,
  weightKg,
  floorKj,
  steady = false,
}: DayTargetInput): DayTarget {
  const creditKj = dayCreditKj(sessions, { averageKj, weightKg })
  const cut =
    steady || floorKj === undefined
      ? 0
      : Math.min(Math.max(usualKj, 0), averageKj * MAX_REST_CUT)
  const startKj = Math.max(
    averageKj - cut,
    Math.min(averageKj, floorKj ?? averageKj),
  )
  const energyKj = startKj + creditKj
  return {
    load:
      sessions.length === 0
        ? 'rest'
        : creditKj >= averageKj * HARD_SHARE
          ? 'long'
          : 'training',
    energyKj: Math.round(energyKj),
    ...rangeAround(energyKj, unit, floorKj),
    creditKj: Math.round(creditKj),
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
  long: 'Hard training day',
}

/**
 * What is left of a day's targets, for a tool result. Worked out here so
 * the reply quotes it rather than doing the sum, which is where the models
 * slip. Over the energy target reads as over, never as a negative left.
 */
export function leftText(
  day: string,
  leftKj: number,
  leftProteinG: number,
  unit: EnergyUnit,
): string {
  const amount = (kj: number) =>
    `${formatEnergy(kj, 'kJ')}${unit === 'kcal' ? ` (${formatEnergy(kj, 'kcal')})` : ''}`
  const energy =
    leftKj >= 0
      ? `${amount(leftKj)} of energy left`
      : `${amount(-leftKj)} over the energy target`
  const protein =
    Math.round(leftProteinG) > 0
      ? `${Math.round(leftProteinG)} g protein to go`
      : 'protein target reached'
  return `Against ${day}'s targets: ${energy}, ${protein}. Quote these figures rather than adding up yourself.`
}
