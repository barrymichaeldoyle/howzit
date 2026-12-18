import { liftText } from '@/convex/lib/coach'
import { liftWeight, type WeightUnit } from '@/convex/lib/weight'
import { shiftDay } from '@/convex/lib/day'
import {
  exerciseFor,
  MUSCLES,
  muscleLoad,
  type Exercise,
  type Muscle,
  type MuscleLoad,
} from '@/convex/lib/exercises'

export type LiftRow = {
  day: string
  exercise: string
  weightKg: number
  reps: number[]
  // Set only when the weight changed between sets.
  setWeightsKg?: number[]
  // The reps are seconds held.
  timed?: boolean
}

export type ExerciseHistory = {
  // Stable across spellings: the library id, or the name in lower case.
  key: string
  // The library's name, or the name as last written.
  name: string
  exercise: Exercise | null
  // Newest first.
  sessions: LiftRow[]
  // The heaviest weight lifted for at least one rep. Zero for bodyweight.
  bestKg: number
}

/** One exercise's muscles to light: what it works, and fainter, what helps. */
export function loadOf(exercise: Exercise): MuscleLoad {
  return Object.fromEntries([
    ...exercise.secondary.map((muscle) => [muscle, 0.4]),
    ...exercise.primary.map((muscle) => [muscle, 1]),
  ]) as MuscleLoad
}

/** The key two spellings of one exercise share. */
export function exerciseKey(name: string): string {
  return exerciseFor(name)?.id ?? name.trim().toLowerCase()
}

/**
 * Lifts grouped by exercise, the most recently done first. Expects the
 * rows newest first, as the history query returns them.
 */
export function exerciseHistories(lifts: LiftRow[]): ExerciseHistory[] {
  const byKey = new Map<string, ExerciseHistory>()
  for (const lift of lifts) {
    const key = exerciseKey(lift.exercise)
    const found = byKey.get(key)
    if (found === undefined) {
      const exercise = exerciseFor(lift.exercise)
      byKey.set(key, {
        key,
        name: exercise?.name ?? lift.exercise.trim(),
        exercise,
        sessions: [lift],
        bestKg: lift.weightKg,
      })
    } else {
      found.sessions.push(lift)
      found.bestKg = Math.max(found.bestKg, lift.weightKg)
    }
  }
  return [...byKey.values()]
}

/**
 * "60 kg, 8/8/8/7", or "12/10/10" for bodyweight. A weight that changed
 * between sets reads "60 kg, 8 then 50 kg, 8/6".
 */
export function setsText(
  lift: Pick<LiftRow, 'weightKg' | 'reps' | 'setWeightsKg' | 'timed'>,
  unit: WeightUnit,
): string {
  if (lift.setWeightsKg === undefined) {
    const reps = `${lift.reps.join('/')}${lift.timed === true ? ' s' : ''}`
    return lift.weightKg > 0
      ? `${liftWeight(lift.weightKg, unit)} ${unit}, ${reps}`
      : reps
  }
  return liftText(lift, unit)
}

/**
 * The most a session showed, for a trend line: the weight, or for a
 * bodyweight exercise the most reps in a set.
 */
export function sessionTop(lift: Pick<LiftRow, 'weightKg' | 'reps'>): number {
  return lift.weightKg > 0 ? lift.weightKg : Math.max(0, ...lift.reps)
}

/** How many sets of the 7 days to `today` worked each muscle hardest. */
export type WeekMuscles = {
  load: MuscleLoad
  // Sets where the muscle did most of the work, busiest first.
  sets: { muscle: Muscle; sets: number }[]
  // Every set done, whatever it worked.
  totalSets: number
  days: number
}

export function weekMuscles(lifts: LiftRow[], today: string): WeekMuscles {
  const from = shiftDay(today, -6)
  const recent = lifts.filter((lift) => lift.day >= from && lift.day <= today)
  const items = recent.flatMap((lift) => {
    const exercise = exerciseFor(lift.exercise)
    return exercise === null ? [] : [{ exercise, sets: lift.reps.length }]
  })
  const counts = new Map<Muscle, number>()
  for (const { exercise, sets } of items) {
    for (const muscle of exercise.primary) {
      counts.set(muscle, (counts.get(muscle) ?? 0) + sets)
    }
  }
  const busiest = MUSCLES.flatMap((muscle) => {
    const count = counts.get(muscle) ?? 0
    return count > 0 ? [{ muscle, sets: count }] : []
  })
  // Sorted in place: the phone's JavaScript engine has no `toSorted`, and
  // `flatMap` has already made a copy.
  busiest.sort((a, b) => b.sets - a.sets)
  return {
    load: muscleLoad(items),
    sets: busiest,
    totalSets: recent.reduce((sum, lift) => sum + lift.reps.length, 0),
    days: new Set(recent.map((lift) => lift.day)).size,
  }
}

/** The number of sets a planned line asks for: "4 x 8" is 4. */
export function plannedSets(rest: string): number {
  const found = /(\d+)\s*[x×]\s*\d+/.exec(rest)
  return found === null ? 1 : Number(found[1])
}
