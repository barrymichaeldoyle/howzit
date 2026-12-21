import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Id } from './_generated/dataModel'
import { api, internal } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const today = '2026-12-11'
const run = {
  id: 'HK-RUN-1',
  day: '2026-12-09',
  description: 'Run, 5.2 km',
  minutes: 31,
  energyKj: 1600,
}

async function setUp() {
  const t = convexTest(schema, modules)
  const asBarry = t.withIdentity(barry)
  const profileId = await asBarry.mutation(api.profiles.ensure, {})
  await asBarry.mutation(api.health.connect)
  return { t, asBarry, profileId }
}

const workoutsOn = (t: ReturnType<typeof convexTest>) =>
  t.run((ctx) => ctx.db.query('workouts').collect())

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(`${today}T10:00:00Z`))
})
afterEach(() => {
  vi.useRealTimers()
})

describe('health.backfill', () => {
  it('brings in figures, workouts and weigh-ins, once', async () => {
    const { t, asBarry } = await setUp()
    const first = {
      days: [{ day: '2026-11-20', steps: 8000, sleepMinutes: 420 }],
      workouts: [run],
      weights: [
        { day: '2026-12-01', kg: 86.24 },
        { day: '2026-11-24', kg: 87 },
      ],
    }
    await asBarry.mutation(api.health.backfill, first)
    // A second run, as after a restart, changes nothing.
    await asBarry.mutation(api.health.backfill, {
      ...first,
      workouts: [{ ...run, id: 'HK-RUN-2' }],
    })

    const day = await asBarry.query(api.days.get, { day: run.day })
    expect(day?.workouts).toHaveLength(1)
    expect(day?.workouts[0]).toMatchObject({
      description: 'Run, 5.2 km',
      minutes: 31,
      fromHealth: true,
    })
    expect(await asBarry.query(api.days.weights)).toEqual([
      { day: '2026-11-24', kg: 87 },
      { day: '2026-12-01', kg: 86.2 },
    ])
    // The newest weigh-in becomes the profile's weight.
    expect((await asBarry.query(api.profiles.me))?.weightKg).toBe(86.2)
    const stored = await t.run((ctx) => ctx.db.query('healthDays').collect())
    expect(stored).toHaveLength(1)
    // The imported run counts as a training day.
    const game = await asBarry.query(api.game.summary, { today })
    expect(game?.days.total).toBe(1)
  })

  it('refuses days older than four weeks', async () => {
    const { asBarry } = await setUp()
    await expect(
      asBarry.mutation(api.health.backfill, {
        days: [],
        workouts: [{ ...run, day: '2026-10-01' }],
      }),
    ).rejects.toThrow(/date and time/)
  })
})

describe('health.sync', () => {
  it('ticks off the planned session a synced workout stands for', async () => {
    const { t, asBarry, profileId } = await setUp()
    await t.mutation(internal.coachData.addPlan, {
      profileId,
      day: today,
      kind: 'workout',
      title: 'Run, 5 km easy',
      details: '',
      minutes: 30,
      energyKj: 1650,
      proteinG: 0,
    })
    await asBarry.mutation(api.health.sync, {
      days: [],
      workouts: [{ ...run, day: today }],
    })
    const plans = await t.run((ctx) => ctx.db.query('plans').collect())
    expect(plans[0]?.doneAt).toBeDefined()
  })

  it('does nothing until Apple Health is connected', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.ensure, {})
    await asBarry.mutation(api.health.sync, { days: [], workouts: [run] })
    expect(
      (await asBarry.query(api.days.get, { day: run.day }))?.workouts,
    ).toEqual([])
  })

  it('adds a workout once however often it is sent', async () => {
    const { asBarry } = await setUp()
    for (let round = 0; round < 3; round++) {
      await asBarry.mutation(api.health.sync, { days: [], workouts: [run] })
    }
    expect(
      (await asBarry.query(api.days.get, { day: run.day }))?.workouts,
    ).toHaveLength(1)
  })

  it('does not bring back a workout the person removed', async () => {
    const { asBarry } = await setUp()
    await asBarry.mutation(api.health.sync, { days: [], workouts: [run] })
    const day = await asBarry.query(api.days.get, { day: run.day })
    const workout = day?.workouts[0]
    if (workout === undefined) {
      throw new Error('No workout')
    }
    await asBarry.mutation(api.log.removeWorkout, { workoutId: workout._id })
    await asBarry.mutation(api.health.sync, { days: [], workouts: [run] })
    expect(
      (await asBarry.query(api.days.get, { day: run.day }))?.workouts,
    ).toEqual([])
  })

  it('leaves out a session the person already told the coach about', async () => {
    const { t, asBarry, profileId } = await setUp()
    await t.mutation(internal.coachData.logWorkout, {
      profileId,
      day: run.day,
      description: 'Easy run',
      minutes: 30,
      energyKj: 1500,
    })
    await asBarry.mutation(api.health.sync, { days: [], workouts: [run] })
    const day = await asBarry.query(api.days.get, { day: run.day })
    expect(day?.workouts.map((workout) => workout.description)).toEqual([
      'Easy run',
    ])
  })

  it('keeps a weigh-in the person entered by hand', async () => {
    const { asBarry } = await setUp()
    await asBarry.mutation(api.log.logWeight, { day: today, kg: 85 })
    await asBarry.mutation(api.health.sync, {
      days: [],
      weights: [{ day: today, kg: 84.1 }],
    })
    expect(await asBarry.query(api.days.weights)).toEqual([
      { day: today, kg: 85 },
    ])
  })

  it('keeps imported workouts and drops the figures on disconnect', async () => {
    const { t, asBarry } = await setUp()
    await asBarry.mutation(api.health.sync, {
      days: [{ day: today, steps: 4000 }],
      workouts: [run],
    })
    await asBarry.mutation(api.health.disconnect)
    expect(await t.run((ctx) => ctx.db.query('healthDays').collect())).toEqual(
      [],
    )
    expect(
      (await asBarry.query(api.days.get, { day: run.day }))?.workouts,
    ).toHaveLength(1)
  })
})

describe('health.sync, more than one session in a day', () => {
  const second = { ...run, id: 'HK-RUN-2', day: today }
  const first = { ...run, id: 'HK-RUN-0', day: today }
  const days = [{ day: today }]
  it('keeps a second workout that arrives in a later sync', async () => {
    const { t, asBarry } = await setUp()
    await asBarry.mutation(api.health.sync, { days, workouts: [first] })
    await asBarry.mutation(api.health.sync, {
      days,
      workouts: [first, second],
    })
    const stored = await workoutsOn(t)
    expect(stored).toHaveLength(2)
    expect(stored.every((workout) => workout.fromHealth === true)).toBe(true)
  })

  it('lets one hand-logged session stand for one workout only', async () => {
    const { t, asBarry, profileId } = await setUp()
    await t.run(async (ctx) => {
      await ctx.db.insert('workouts', {
        profileId,
        day: today,
        description: 'Morning run',
        minutes: 30,
        energyKj: 1500,
      })
    })
    await asBarry.mutation(api.health.sync, { days, workouts: [first] })
    expect(await workoutsOn(t)).toHaveLength(1)
    await asBarry.mutation(api.health.sync, {
      days,
      workouts: [first, second],
    })
    expect(await workoutsOn(t)).toHaveLength(2)
  })
})

describe('health.sync, a session also ticked off in gym mode', () => {
  const days = [{ day: today }]
  const lifting = {
    id: 'HK-LIFT-1',
    day: today,
    description: 'Strength training',
    minutes: 72,
    energyKj: 1900,
  }
  const finish = {
    today,
    minutes: 40,
    exercises: ['Bench press', 'Squat'],
  }

  it('measures the gym session when the watch workout arrives after', async () => {
    const { t, asBarry } = await setUp()
    await asBarry.mutation(api.lifts.finishFree, finish)
    await asBarry.mutation(api.health.sync, { days, workouts: [lifting] })
    expect(await workoutsOn(t)).toMatchObject([
      {
        description: 'Gym: Bench press, Squat',
        minutes: 72,
        energyKj: 1900,
        fromHealth: true,
        gym: true,
      },
    ])
  })

  it('names the watch workout when the gym session finishes after', async () => {
    const { t, asBarry } = await setUp()
    await asBarry.mutation(api.health.sync, { days, workouts: [lifting] })
    await asBarry.mutation(api.lifts.finishFree, finish)
    expect(await workoutsOn(t)).toMatchObject([
      {
        description: 'Gym: Bench press, Squat',
        minutes: 72,
        energyKj: 1900,
        fromHealth: true,
        gym: true,
      },
    ])
  })

  it('leaves a run from the same day as its own workout', async () => {
    const { t, asBarry } = await setUp()
    await asBarry.mutation(api.lifts.finishFree, finish)
    await asBarry.mutation(api.health.sync, {
      days,
      workouts: [{ ...run, id: 'HK-RUN-9', day: today }],
    })
    const stored = await workoutsOn(t)
    expect(stored).toHaveLength(2)
    expect(stored.find((one) => one.gym === true)?.minutes).toBe(40)
  })

  it('ticks a planned session off on the watch workout already in', async () => {
    const { t, asBarry, profileId } = await setUp()
    const added = await t.mutation(internal.coachData.addPlan, {
      profileId,
      day: today,
      kind: 'workout',
      title: 'Gym, legs',
      details: '1. Leg press: 4 x 8 at 60 kg',
      minutes: 60,
      energyKj: 1200,
      proteinG: 0,
    })
    const planId = added.replace(/^.*id /, '').replace('.', '') as Id<'plans'>
    await asBarry.mutation(api.health.sync, { days, workouts: [lifting] })
    await asBarry.mutation(api.lifts.finishSession, {
      today,
      planId,
      minutes: 40,
    })
    expect((await asBarry.query(api.plans.get, { planId }))?.done).toBe(true)
    expect(await workoutsOn(t)).toMatchObject([
      { description: 'Gym, legs', minutes: 72, energyKj: 1900, gym: true },
    ])
  })
})

describe('health.prompt', () => {
  it('offers after a few days, backs off on "Not now", stops once connected', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    const profileId = await asBarry.mutation(api.profiles.ensure, {})
    expect(await asBarry.query(api.health.prompt, { today })).toBe(false)

    await t.run(async (ctx) => {
      await ctx.db.patch(profileId, {
        onboardedAt: new Date('2026-12-01T10:00:00Z').getTime(),
      })
    })
    expect(await asBarry.query(api.health.prompt, { today })).toBe(true)

    await asBarry.mutation(api.health.dismissPrompt, { day: today })
    expect(await asBarry.query(api.health.prompt, { today })).toBe(false)
    expect(
      await asBarry.query(api.health.prompt, { today: '2026-12-18' }),
    ).toBe(true)

    await asBarry.mutation(api.health.connect)
    expect(
      await asBarry.query(api.health.prompt, { today: '2026-12-18' }),
    ).toBe(false)
  })
})
