import type { SessionLine } from '@/convex/lib/exercises'

// What a planned line asks for: "4 x 8 at 60 kg, rest 90 s". Each part is
// null when the line does not say.
export type Prescription = {
  sets: number | null
  // The low end of a range, so "8-12" starts at 8.
  reps: number | null
  weightKg: number | null
  restSeconds: number | null
}

const SETS_REPS = /(\d+)\s*(?:[x×]|sets?\s+of)\s*(\d+)/i
const WEIGHT = /(\d+(?:[.,]\d+)?)\s*(kg|lb|lbs)\b/i
const REST =
  /rest\D{0,12}?(\d+(?:[.,]\d+)?)\s*(?:[-–to]+\s*\d+\s*)?(s\b|sec|seconds?|min|minutes?|m\b)/i

const number = (text: string) => Number(text.replace(',', '.'))

/** Reads the sets, reps, weight and rest out of a planned line. */
export function prescription(text: string): Prescription {
  const setsReps = SETS_REPS.exec(text)
  const weight = WEIGHT.exec(text)
  const rest = REST.exec(text)
  let weightKg: number | null = null
  if (weight !== null) {
    const value = number(weight[1] ?? '')
    weightKg = /^lb/i.test(weight[2] ?? '')
      ? Math.round(value * 0.453592 * 10) / 10
      : value
  }
  let restSeconds: number | null = null
  if (rest !== null) {
    const value = number(rest[1] ?? '')
    restSeconds = /^m/i.test(rest[2] ?? '') ? value * 60 : value
  }
  return {
    sets: setsReps === null ? null : Number(setsReps[1]),
    reps: setsReps === null ? null : Number(setsReps[2]),
    weightKg,
    restSeconds,
  }
}

// Sets are only ever added to the end, so a set's place when it is made
// stays its id for the whole session.
type GymSet = { id: number; reps: number; done: boolean }

export type GymExercise = {
  name: string
  // The planned line after the name, shown as a reminder.
  plan: string
  weightKg: number
  sets: GymSet[]
}

export type LastSession = { weightKg: number; reps: number[] }

const DEFAULT_SETS = 3
const DEFAULT_REPS = 10
const MAX_SETS = 10

/**
 * The sets to start an exercise with. The plan's numbers win, then the
 * last time it was done, then three sets of ten.
 */
export function startingExercise(
  line: Pick<SessionLine, 'name' | 'rest'>,
  last: LastSession | undefined,
): GymExercise {
  const planned = prescription(line.rest)
  const count = Math.min(
    planned.sets ?? last?.reps.length ?? DEFAULT_SETS,
    MAX_SETS,
  )
  return {
    name: line.name,
    plan: line.rest,
    weightKg: planned.weightKg ?? last?.weightKg ?? 0,
    sets: Array.from({ length: count }, (_, index) => ({
      id: index,
      reps:
        planned.reps ?? last?.reps[index] ?? last?.reps.at(-1) ?? DEFAULT_REPS,
      done: false,
    })),
  }
}

const DEFAULT_REST_SECONDS = 90

/** How long to rest after a set of this exercise. */
export function restFor(exercise: Pick<GymExercise, 'plan'>): number {
  return prescription(exercise.plan).restSeconds ?? DEFAULT_REST_SECONDS
}

/** The lifts to save: each exercise with a set done, and only those sets. */
export function liftsDone(
  exercises: GymExercise[],
): { exercise: string; weightKg: number; reps: number[] }[] {
  return exercises.flatMap((exercise) => {
    const reps = exercise.sets
      .filter((set) => set.done && set.reps > 0)
      .map((set) => set.reps)
    return reps.length === 0
      ? []
      : [{ exercise: exercise.name, weightKg: exercise.weightKg, reps }]
  })
}

/** "1:05" for 65 seconds. Never below zero. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds))
  const minutes = Math.floor(whole / 60)
  return `${minutes}:${String(whole % 60).padStart(2, '0')}`
}
