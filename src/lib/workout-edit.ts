import { inUnit, kcalToKj, type EnergyUnit } from '@/convex/lib/energy'
import { parseFigure } from '@/lib/entry-edit'

/** The workout sheet's fields, as typed. */
export type WorkoutDraft = {
  description: string
  minutes: string
  energy: string
  // Set once the person types the energy, which then stops following the
  // length.
  ownEnergy: boolean
}

type Logged = { description: string; minutes: number; energyKj: number }

const DISTANCE =
  /\d\s*(?:k|kms?|kilomet(?:re|er)s?|mi|miles?)\b|\d{3,}\s*(?:m|met(?:re|er)s?)\b|\b(?:marathon|parkrun)\b/i

/**
 * Whether the words give a distance. Covering 5 km burns about the same
 * energy at any running pace, so the time alone says little about it.
 */
export function hasDistance(description: string): boolean {
  return DISTANCE.test(description)
}

// Zero means unknown, so the field is left empty.
const figure = (n: number) => (n > 0 ? String(Math.round(n)) : '')

export function workoutDraftOf(
  workout: Logged,
  unit: EnergyUnit,
): WorkoutDraft {
  return {
    description: workout.description,
    minutes: figure(workout.minutes),
    energy: figure(inUnit(workout.energyKj, unit)),
    ownEnergy: false,
  }
}

/**
 * The draft with a new length. A session with no distance burns in step
 * with its length, so its energy follows. It is worked out from the logged
 * figures each time, since the length passes through "4" on its way to "45".
 */
export function withMinutes(
  draft: WorkoutDraft,
  minutes: string,
  logged: Logged,
  unit: EnergyUnit,
): WorkoutDraft {
  const next = { ...draft, minutes }
  if (draft.ownEnergy) {
    return next
  }
  const length = parseFigure(minutes)
  const follows =
    length !== null &&
    length > 0 &&
    logged.minutes > 0 &&
    !hasDistance(draft.description)
  const energyKj = follows
    ? (logged.energyKj * length) / logged.minutes
    : logged.energyKj
  return { ...next, energy: figure(inUnit(energyKj, unit)) }
}

/** The draft as a save, or what to fix first. */
export function workoutEditOf(
  draft: WorkoutDraft,
  unit: EnergyUnit,
): { edit: Logged } | { problem: string } {
  const description = draft.description.trim()
  if (description === '') {
    return { problem: 'Say what the workout was.' }
  }
  const minutes = parseFigure(draft.minutes) ?? 0
  if (Number.isNaN(minutes)) {
    return { problem: 'Give the length in minutes, or leave it empty.' }
  }
  const energy = parseFigure(draft.energy) ?? 0
  if (Number.isNaN(energy)) {
    return { problem: `Give the energy in ${unit}, or leave it empty.` }
  }
  return {
    edit: {
      description,
      minutes: Math.round(minutes),
      energyKj: Math.round(unit === 'kcal' ? kcalToKj(energy) : energy),
    },
  }
}
