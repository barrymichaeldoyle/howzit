import { v, type Infer } from 'convex/values'
import { daysBetween } from './day'
import type { Activity } from './person'

// Workouts and weigh-ins the phone reads from Apple Health, and how they
// join the person's own log without counting anything twice.

/** How far back the first import reaches when Apple Health is connected. */
export const BACKFILL_DAYS = 28

export const healthWorkout = v.object({
  // Apple Health's own id for the workout, so it is only brought in once.
  id: v.string(),
  day: v.string(),
  description: v.string(),
  minutes: v.number(),
  energyKj: v.number(),
})
export type HealthWorkout = Infer<typeof healthWorkout>

export const healthWeight = v.object({ day: v.string(), kg: v.number() })

const MAX_MINUTES = 24 * 60
const MAX_ENERGY_KJ = 60_000
const MAX_DESCRIPTION = 80

/** A workout from the phone, made safe to store. Null when it is unusable. */
export function cleanHealthWorkout(raw: HealthWorkout): HealthWorkout | null {
  const description = raw.description.trim().slice(0, MAX_DESCRIPTION)
  if (
    raw.id === '' ||
    raw.id.length > 64 ||
    description === '' ||
    !Number.isFinite(raw.minutes) ||
    raw.minutes < 0 ||
    raw.minutes > MAX_MINUTES
  ) {
    return null
  }
  const energyKj =
    Number.isFinite(raw.energyKj) &&
    raw.energyKj > 0 &&
    raw.energyKj <= MAX_ENERGY_KJ
      ? Math.round(raw.energyKj)
      : 0
  return {
    id: raw.id,
    day: raw.day,
    description,
    minutes: Math.round(raw.minutes),
    energyKj,
  }
}

// A watch and the person rarely agree to the minute.
const SAME_SESSION_MINUTES = 15

/**
 * The workouts from Apple Health worth adding to a day that may already
 * hold sessions the person told the coach about. A session told to the
 * coach and recorded by a watch is one session: each logged one of about
 * the same length, or of unknown length, stands for one from Apple Health.
 */
export function workoutsToAdd(
  logged: readonly { minutes: number }[],
  incoming: readonly HealthWorkout[],
): HealthWorkout[] {
  const unmatched = logged.map((workout) => workout.minutes)
  const add: HealthWorkout[] = []
  for (const workout of incoming) {
    const twin = unmatched.findIndex(
      (minutes) =>
        minutes === 0 ||
        Math.abs(minutes - workout.minutes) <= SAME_SESSION_MINUTES,
    )
    if (twin === -1) {
      add.push(workout)
    } else {
      unmatched.splice(twin, 1)
    }
  }
  return add
}

// The offer on Today, for someone who skipped Apple Health in onboarding.
// Not on the first days, when there is enough to take in already.
const ASK_AFTER_DAYS = 2
const ASK_GAP_DAYS = 7
const ASK_TIMES = 3

/**
 * Whether Today offers to connect Apple Health. Never once the person has
 * connected or disconnected: either way they know where it is.
 */
export function offersHealth(state: {
  appleHealth: boolean | undefined
  // The day onboarding finished. Undefined before it has.
  onboardedDay: string | undefined
  asked: { times: number; day: string } | undefined
  today: string
}): boolean {
  const { appleHealth, onboardedDay, asked, today } = state
  if (appleHealth !== undefined || onboardedDay === undefined) {
    return false
  }
  if (daysBetween(onboardedDay, today) < ASK_AFTER_DAYS) {
    return false
  }
  return (
    asked === undefined ||
    (asked.times < ASK_TIMES && daysBetween(asked.day, today) >= ASK_GAP_DAYS)
  )
}

/**
 * An activity level read from recent weeks of steps and workouts, offered
 * in onboarding in place of a guess. Null when there is nothing to go on.
 */
export function suggestActivity(recent: {
  // Average steps a day over days that have any. Undefined with none.
  stepsPerDay: number | undefined
  workoutsPerWeek: number
}): Activity | null {
  const { stepsPerDay, workoutsPerWeek } = recent
  if (stepsPerDay === undefined && workoutsPerWeek === 0) {
    return null
  }
  const steps = stepsPerDay ?? 0
  if (workoutsPerWeek >= 5 || steps >= 12_000) {
    return 'active'
  }
  if (workoutsPerWeek >= 3 || steps >= 9000) {
    return 'moderate'
  }
  if (workoutsPerWeek >= 1 || steps >= 5500) {
    return 'light'
  }
  return 'sedentary'
}

/**
 * Where the person's watch records their workouts, when it does: Apple
 * Health, or Garmin when it shares activities. Their own sessions then
 * arrive with a measured time and energy, so the app only keeps the sets.
 */
export function watchSource(state: {
  appleHealth: boolean | undefined
  garminActivities: boolean
}): 'Apple Health' | 'Garmin' | null {
  if (state.appleHealth === true) {
    return 'Apple Health'
  }
  return state.garminActivities ? 'Garmin' : null
}
