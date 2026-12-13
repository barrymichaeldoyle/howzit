import { describe, expect, it } from 'vitest'
import {
  cleanHealthWorkout,
  offersHealth,
  suggestActivity,
  workoutsToAdd,
  type HealthWorkout,
} from './healthImport'

const run = (over: Partial<HealthWorkout> = {}): HealthWorkout => ({
  id: 'A1',
  day: '2026-12-12',
  description: 'Run, 5.2 km',
  minutes: 31,
  energyKj: 1600,
  ...over,
})

describe('cleanHealthWorkout', () => {
  it('keeps a plain workout and rounds its figures', () => {
    expect(
      cleanHealthWorkout(run({ minutes: 31.4, energyKj: 1599.6 })),
    ).toEqual(run({ minutes: 31, energyKj: 1600 }))
  })

  it('drops energy it cannot trust and keeps the workout', () => {
    expect(cleanHealthWorkout(run({ energyKj: -5 }))?.energyKj).toBe(0)
    expect(cleanHealthWorkout(run({ energyKj: 900_000 }))?.energyKj).toBe(0)
  })

  it('refuses a workout with no id, no name or an impossible length', () => {
    expect(cleanHealthWorkout(run({ id: '' }))).toBeNull()
    expect(cleanHealthWorkout(run({ description: '  ' }))).toBeNull()
    expect(cleanHealthWorkout(run({ minutes: 5000 }))).toBeNull()
    expect(cleanHealthWorkout(run({ minutes: Number.NaN }))).toBeNull()
  })

  it('trims a long name', () => {
    expect(
      cleanHealthWorkout(run({ description: 'x'.repeat(200) }))?.description,
    ).toHaveLength(80)
  })
})

describe('workoutsToAdd', () => {
  it('adds everything to a day with nothing logged', () => {
    expect(workoutsToAdd([], [run(), run({ id: 'B2' })])).toHaveLength(2)
  })

  it('treats a session of about the same length as already logged', () => {
    expect(workoutsToAdd([{ minutes: 30 }], [run()])).toEqual([])
    expect(workoutsToAdd([{ minutes: 60 }], [run()])).toEqual([run()])
  })

  it('lets a session of unknown length stand for one from the watch', () => {
    expect(workoutsToAdd([{ minutes: 0 }], [run()])).toEqual([])
  })

  it('matches each logged session once', () => {
    const second = run({ id: 'B2', minutes: 33 })
    expect(workoutsToAdd([{ minutes: 30 }], [run(), second])).toEqual([second])
  })
})

describe('suggestActivity', () => {
  it('has nothing to say without steps or workouts', () => {
    expect(
      suggestActivity({ stepsPerDay: undefined, workoutsPerWeek: 0 }),
    ).toBeNull()
  })

  it('reads the level from steps', () => {
    expect(suggestActivity({ stepsPerDay: 3000, workoutsPerWeek: 0 })).toBe(
      'sedentary',
    )
    expect(suggestActivity({ stepsPerDay: 6000, workoutsPerWeek: 0 })).toBe(
      'light',
    )
    expect(suggestActivity({ stepsPerDay: 9500, workoutsPerWeek: 0 })).toBe(
      'moderate',
    )
    expect(suggestActivity({ stepsPerDay: 13_000, workoutsPerWeek: 0 })).toBe(
      'active',
    )
  })

  it('lets regular training lift a quiet step count', () => {
    expect(suggestActivity({ stepsPerDay: 3000, workoutsPerWeek: 3 })).toBe(
      'moderate',
    )
    expect(
      suggestActivity({ stepsPerDay: undefined, workoutsPerWeek: 5 }),
    ).toBe('active')
  })
})

describe('offersHealth', () => {
  const skipped = {
    appleHealth: undefined,
    onboardedDay: '2026-12-01',
    asked: undefined,
    today: '2026-12-03',
  }

  it('waits two days after onboarding', () => {
    expect(offersHealth({ ...skipped, today: '2026-12-01' })).toBe(false)
    expect(offersHealth({ ...skipped, today: '2026-12-02' })).toBe(false)
    expect(offersHealth(skipped)).toBe(true)
  })

  it('never asks before onboarding is finished', () => {
    expect(offersHealth({ ...skipped, onboardedDay: undefined })).toBe(false)
  })

  it('never asks once connected or disconnected', () => {
    expect(offersHealth({ ...skipped, appleHealth: true })).toBe(false)
    expect(offersHealth({ ...skipped, appleHealth: false })).toBe(false)
  })

  it('comes back a week after "Not now"', () => {
    const asked = { times: 1, day: '2026-12-03' }
    expect(offersHealth({ ...skipped, asked, today: '2026-12-09' })).toBe(false)
    expect(offersHealth({ ...skipped, asked, today: '2026-12-10' })).toBe(true)
  })

  it('stops after three refusals', () => {
    const asked = { times: 3, day: '2026-12-03' }
    expect(offersHealth({ ...skipped, asked, today: '2027-06-01' })).toBe(false)
  })
})
