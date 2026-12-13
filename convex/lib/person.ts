import { v, type Infer } from 'convex/values'

export const sex = v.union(
  v.literal('female'),
  v.literal('male'),
  v.literal('unspecified'),
)
export type Sex = Infer<typeof sex>

export const activity = v.union(
  v.literal('sedentary'),
  v.literal('light'),
  v.literal('moderate'),
  v.literal('active'),
)
export type Activity = Infer<typeof activity>

export const goal = v.union(
  v.literal('lose'),
  v.literal('maintain'),
  v.literal('gain'),
  // Training towards an event: a race, a triathlon, a long hike.
  v.literal('train'),
)
export type Goal = Infer<typeof goal>

export const lifeStage = v.union(
  v.literal('none'),
  v.literal('pregnant'),
  v.literal('breastfeeding'),
)
export type LifeStage = Infer<typeof lifeStage>

export const ACTIVITY_LABELS: Record<Activity, string> = {
  sedentary: 'Mostly sitting',
  light: 'On my feet a bit',
  moderate: 'Active most days',
  active: 'Very active',
}

export const GOAL_LABELS: Record<Goal, string> = {
  lose: 'Lose weight',
  maintain: 'Eat better and hold my weight',
  gain: 'Build muscle',
  train: 'Train for an event',
}

/** The limits a person's details must sit inside. Shared by form and server. */
export const LIMITS = {
  age: { min: 16, max: 100 },
  heightCm: { min: 120, max: 230 },
  weightKg: { min: 30, max: 300 },
  name: { max: 40 },
  notes: { max: 500 },
} as const

export type Details = {
  sex: Sex
  birthYear: number
  heightCm: number
  weightKg: number
  activity: Activity
  goal: Goal
  lifeStage: LifeStage
}

export function ageIn(year: number, birthYear: number): number {
  return year - birthYear
}

/** The first thing wrong with a set of details, or null when they are fine. */
export function detailsProblem(details: Details, year: number): string | null {
  const age = ageIn(year, details.birthYear)
  if (
    !Number.isInteger(details.birthYear) ||
    age < LIMITS.age.min ||
    age > LIMITS.age.max
  ) {
    return `Age must be between ${LIMITS.age.min} and ${LIMITS.age.max}`
  }
  if (
    !(details.heightCm >= LIMITS.heightCm.min) ||
    !(details.heightCm <= LIMITS.heightCm.max)
  ) {
    return `Height must be between ${LIMITS.heightCm.min} and ${LIMITS.heightCm.max} cm`
  }
  if (
    !(details.weightKg >= LIMITS.weightKg.min) ||
    !(details.weightKg <= LIMITS.weightKg.max)
  ) {
    return `Weight must be between ${LIMITS.weightKg.min} and ${LIMITS.weightKg.max} kg`
  }
  return null
}

const CM_PER_INCH = 2.54
const KG_PER_LB = 0.45359237

export function feetInchesToCm(feet: number, inches: number): number {
  return (feet * 12 + inches) * CM_PER_INCH
}

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const total = Math.round(cm / CM_PER_INCH)
  return { feet: Math.floor(total / 12), inches: total % 12 }
}

export function lbToKg(lb: number): number {
  return lb * KG_PER_LB
}

export function kgToLb(kg: number): number {
  return kg / KG_PER_LB
}

const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/

export function isClockTime(value: string): boolean {
  return CLOCK_TIME.test(value)
}

/** Which local notifications the phone schedules, see `use-reminders.ts`. */
export const reminders = v.object({
  // An evening nudge on days with nothing logged yet.
  log: v.boolean(),
  // `HH:MM` on the phone's clock.
  logTime: v.string(),
  // A morning note on days with something planned.
  plan: v.boolean(),
  // A nudge when a week has passed since the last weigh-in.
  weighIn: v.boolean(),
})
export type Reminders = Infer<typeof reminders>
