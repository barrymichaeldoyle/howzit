import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Id } from './_generated/dataModel'
import { api, internal } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const today = '2026-12-15'
const gym = {
  kind: 'workout' as const,
  title: 'Gym, legs',
  details: '1. Leg press: 4 x 8 at 60 kg\n2. Romanian deadlift: 3 x 10',
  minutes: 60,
  energyKj: 1200,
  proteinG: 0,
}

async function setUp() {
  const t = convexTest(schema, modules)
  const asBarry = t.withIdentity(barry)
  const profileId = await asBarry.mutation(api.profiles.ensure, {})
  const added = await t.mutation(internal.coachData.addPlan, {
    profileId,
    day: today,
    ...gym,
  })
  const planId = added.replace(/^.*id /, '').replace('.', '') as Id<'plans'>
  return { t, asBarry, planId }
}

describe('lifts.finishSession', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-15T10:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('saves the sets, ticks the plan and logs the real minutes', async () => {
    const { t, asBarry, planId } = await setUp()
    await asBarry.mutation(api.lifts.finishSession, {
      today,
      planId,
      minutes: 45,
      lifts: [
        { exercise: 'Leg press', weightKg: 60, reps: [8, 8, 8, 7] },
        { exercise: 'Romanian deadlift', weightKg: 30, reps: [10, 10] },
      ],
    })
    const history = await asBarry.query(api.lifts.history, {})
    expect(history.map((lift) => lift.exercise).toSorted()).toEqual([
      'Leg press',
      'Romanian deadlift',
    ])
    expect((await asBarry.query(api.plans.get, { planId }))?.done).toBe(true)
    const workouts = await t.run((ctx) => ctx.db.query('workouts').collect())
    expect(workouts).toMatchObject([{ day: today, minutes: 45, energyKj: 900 }])
  })

  it('replaces an exercise already logged that day, not doubling it', async () => {
    const { asBarry, planId } = await setUp()
    const finish = (reps: number[]) =>
      asBarry.mutation(api.lifts.finishSession, {
        today,
        planId,
        minutes: 30,
        lifts: [{ exercise: 'Leg press', weightKg: 60, reps }],
      })
    await finish([8])
    await finish([8, 8])
    const history = await asBarry.query(api.lifts.history, {})
    expect(history).toMatchObject([{ reps: [8, 8] }])
  })

  it('refuses nonsense sets and another person’s plan', async () => {
    const { t, asBarry, planId } = await setUp()
    await expect(
      asBarry.mutation(api.lifts.finishSession, {
        today,
        planId,
        minutes: 30,
        lifts: [{ exercise: 'Leg press', weightKg: -5, reps: [8] }],
      }),
    ).rejects.toThrow('Check the sets')
    const someone = t.withIdentity({ tokenIdentifier: 'https://clerk.test|x' })
    await someone.mutation(api.profiles.ensure, {})
    await expect(
      someone.mutation(api.lifts.finishSession, {
        today,
        planId,
        minutes: 30,
        lifts: [],
      }),
    ).rejects.toThrow('not in your plan')
  })
})

describe('coachData.logLift', () => {
  it('keeps a weight for each set and clears it on a correction', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    const profileId = await asBarry.mutation(api.profiles.ensure, {})
    const log = (lift: { weightKg: number; setWeightsKg?: number[] }) =>
      t.mutation(internal.coachData.logLift, {
        profileId,
        day: today,
        exercise: 'Bench press',
        reps: [8, 8, 6],
        ...lift,
      })

    expect(await log({ weightKg: 60, setWeightsKg: [60, 50, 50] })).toBe(
      'Saved: Bench press, 60 kg, 8 then 50 kg, 8/6.',
    )
    expect(await asBarry.query(api.lifts.history, {})).toMatchObject([
      { weightKg: 60, setWeightsKg: [60, 50, 50] },
    ])

    await log({ weightKg: 55 })
    const [lift] = await asBarry.query(api.lifts.history, {})
    expect(lift).toMatchObject({ weightKg: 55, reps: [8, 8, 6] })
    expect(lift).not.toHaveProperty('setWeightsKg')
  })
})

describe('coachData.updateWorkout', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-15T10:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('gives a gym session its real length and keeps it a gym session', async () => {
    const { t, asBarry } = await setUp()
    await asBarry.mutation(api.lifts.finishFree, {
      today,
      minutes: 35,
      exercises: ['Squat'],
    })
    const [workout] = await t.run((ctx) => ctx.db.query('workouts').collect())
    if (workout === undefined) {
      throw new Error('no workout')
    }
    expect(
      await t.mutation(internal.coachData.updateWorkout, {
        profileId: workout.profileId,
        workoutId: workout._id,
        minutes: 70,
        energyKj: 1500,
      }),
    ).toBe('Workout updated.')
    expect(
      await t.run((ctx) => ctx.db.query('workouts').collect()),
    ).toMatchObject([{ minutes: 70, energyKj: 1500, gym: true }])
  })

  it('leaves someone else’s workout alone', async () => {
    const { t, asBarry } = await setUp()
    await asBarry.mutation(api.lifts.finishFree, {
      today,
      minutes: 35,
      exercises: ['Squat'],
    })
    const [workout] = await t.run((ctx) => ctx.db.query('workouts').collect())
    const other = await t
      .withIdentity({ tokenIdentifier: 'https://clerk.test|someone' })
      .mutation(api.profiles.ensure, {})
    expect(
      await t.mutation(internal.coachData.updateWorkout, {
        profileId: other,
        workoutId: workout?._id ?? '',
        minutes: 70,
        energyKj: 1500,
      }),
    ).toContain('No workout')
  })
})
