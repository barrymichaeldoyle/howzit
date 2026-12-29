import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const dad = { tokenIdentifier: 'https://clerk.test|dad' }
const day = '2026-12-11'
const shake = {
  description: 'Shake',
  energyKj: 500,
  proteinG: 24,
  source: 'estimate' as const,
}
const run = { description: 'Run, 5 km', minutes: 30, energyKj: 1650 }

async function setUp() {
  const t = convexTest(schema, modules)
  const asBarry = t.withIdentity(barry)
  const profileId = await asBarry.mutation(api.profiles.ensure, {})
  return { t, asBarry, profileId }
}

describe('days.get', () => {
  it('is null before the profile exists', async () => {
    const t = convexTest(schema, modules)
    expect(await t.withIdentity(barry).query(api.days.get, { day })).toBeNull()
  })

  it('totals food, training and the weigh-in for the day asked', async () => {
    const { t, asBarry, profileId } = await setUp()
    await t.mutation(internal.coachData.logFood, { profileId, day, ...shake })
    await t.mutation(internal.coachData.logFood, { profileId, day, ...shake })
    await t.mutation(internal.coachData.logFood, {
      profileId,
      day: '2026-12-10',
      ...shake,
    })
    await t.mutation(internal.coachData.logWorkout, { profileId, day, ...run })
    await asBarry.mutation(api.log.logWeight, { kg: 84.5, day })

    expect(await asBarry.query(api.days.get, { day })).toMatchObject({
      energyKj: 1000,
      proteinG: 48,
      burnedKj: 1650,
      minutes: 30,
      weightKg: 84.5,
    })
    const yesterday = await asBarry.query(api.days.get, { day: '2026-12-10' })
    expect(yesterday).toMatchObject({ energyKj: 500, weightKg: null })
    expect(yesterday?.workouts).toEqual([])
  })

  it("does not show another person's day", async () => {
    const { t, profileId } = await setUp()
    await t.mutation(internal.coachData.logFood, { profileId, day, ...shake })
    const asDad = t.withIdentity(dad)
    await asDad.mutation(api.profiles.ensure, {})
    expect((await asDad.query(api.days.get, { day }))?.entries).toEqual([])
  })

  it('rejects a malformed day and shows a signed-out caller nothing', async () => {
    const { t, asBarry } = await setUp()
    await expect(asBarry.query(api.days.get, { day: 'today' })).rejects.toThrow(
      'Day must be YYYY-MM-DD',
    )
    expect(await t.query(api.days.get, { day })).toBeNull()
    expect(await t.query(api.profiles.me)).toBeNull()
    expect(await t.query(api.messages.list, {})).toEqual([])
  })
})

describe('days.totals', () => {
  it('logs the same food once per reply, at the same time', async () => {
    const { t, asBarry, profileId } = await setUp()
    const replyId = await t.run(async (ctx) =>
      ctx.db.insert('messages', {
        profileId,
        day,
        role: 'assistant',
        text: '',
        status: 'pending',
      }),
    )
    const log = (time: string) =>
      t.mutation(internal.coachData.logFood, {
        profileId,
        day,
        replyId,
        ...shake,
        time,
      })
    await log('08:00')
    expect(await log('08:00')).toContain('not added again')
    // Another at a different time is a second one.
    await log('11:00')
    const today = await asBarry.query(api.days.get, { day })
    expect(today?.entries).toHaveLength(2)
  })

  it('returns every day in the range, oldest first, zeros included', async () => {
    const { t, asBarry, profileId } = await setUp()
    await t.mutation(internal.coachData.logFood, {
      profileId,
      day,
      ...shake,
      fibreG: 3,
      satFatG: 1,
    })
    // From before fibre and saturated fat were estimated.
    await t.mutation(internal.coachData.logFood, { profileId, day, ...shake })
    await t.mutation(internal.coachData.logWorkout, {
      profileId,
      day: '2026-12-09',
      ...run,
    })
    // Outside the range.
    await t.mutation(internal.coachData.logFood, {
      profileId,
      day: '2026-12-08',
      ...shake,
    })

    expect(
      await asBarry.query(api.days.totals, { last: day, count: 3 }),
    ).toEqual([
      {
        day: '2026-12-09',
        energyKj: 0,
        proteinG: 0,
        fibreG: null,
        satFatG: null,
        minutes: 30,
        logged: false,
      },
      {
        day: '2026-12-10',
        energyKj: 0,
        proteinG: 0,
        fibreG: null,
        satFatG: null,
        minutes: 0,
        logged: false,
      },
      {
        day: '2026-12-11',
        energyKj: 1000,
        proteinG: 48,
        fibreG: 3,
        satFatG: 1,
        minutes: 0,
        logged: true,
      },
    ])
  })

  it('rejects a range that is too long or not a whole number', async () => {
    const { asBarry } = await setUp()
    await expect(
      asBarry.query(api.days.totals, { last: day, count: 36 }),
    ).rejects.toThrow('Count')
    await expect(
      asBarry.query(api.days.totals, { last: day, count: 1.5 }),
    ).rejects.toThrow('Count')
  })
})

describe('editing the log by hand', () => {
  it('removes your own entry and workout', async () => {
    const { t, asBarry, profileId } = await setUp()
    await t.mutation(internal.coachData.logFood, { profileId, day, ...shake })
    await t.mutation(internal.coachData.logWorkout, { profileId, day, ...run })
    const before = await asBarry.query(api.days.get, { day })
    const entryId = before?.entries[0]?._id
    const workoutId = before?.workouts[0]?._id
    if (entryId === undefined || workoutId === undefined) {
      throw new Error('Nothing was logged')
    }

    const asDad = t.withIdentity(dad)
    await expect(
      asDad.mutation(api.log.removeEntry, { entryId }),
    ).rejects.toThrow('not in your log')
    await expect(
      asDad.mutation(api.log.removeWorkout, { workoutId }),
    ).rejects.toThrow('not in your log')

    await asBarry.mutation(api.log.removeEntry, { entryId })
    await asBarry.mutation(api.log.removeWorkout, { workoutId })
    expect(await asBarry.query(api.days.get, { day })).toMatchObject({
      entries: [],
      workouts: [],
    })
  })

  it('edits your own entry and clears emptied figures', async () => {
    const { t, asBarry, profileId } = await setUp()
    await t.mutation(internal.coachData.logFood, {
      profileId,
      day,
      ...shake,
      fibreG: 3,
      time: '14:20',
    })
    const entryId = (await asBarry.query(api.days.get, { day }))?.entries[0]
      ?._id
    if (entryId === undefined) {
      throw new Error('Nothing was logged')
    }
    const edit = {
      entryId,
      description: '  Shake, 1.5 scoops ',
      energyKj: 750.4,
      proteinG: 36,
      satFatG: 2,
    }

    await expect(
      t.withIdentity(dad).mutation(api.log.editEntry, edit),
    ).rejects.toThrow('not in your log')
    await expect(
      asBarry.mutation(api.log.editEntry, { ...edit, proteinG: -1 }),
    ).rejects.toThrow('Protein')
    await expect(
      asBarry.mutation(api.log.editEntry, { ...edit, time: '25:00' }),
    ).rejects.toThrow('HH:MM')
    await expect(
      asBarry.mutation(api.log.editEntry, { ...edit, description: ' ' }),
    ).rejects.toThrow('Describe')

    await asBarry.mutation(api.log.editEntry, edit)
    const after = await asBarry.query(api.days.get, { day })
    expect(after?.entries[0]).toMatchObject({
      description: 'Shake, 1.5 scoops',
      energyKj: 750,
      proteinG: 36,
      satFatG: 2,
      source: 'estimate',
    })
    expect(after?.entries[0]?.fibreG).toBeUndefined()
    expect(after?.entries[0]?.time).toBeUndefined()
    expect(after).toMatchObject({ energyKj: 750, proteinG: 36 })
  })

  it('edits your own workout, but not one a watch measured', async () => {
    const { t, asBarry, profileId } = await setUp()
    await t.mutation(internal.coachData.logWorkout, { profileId, day, ...run })
    const before = await asBarry.query(api.days.get, { day })
    const workoutId = before?.workouts[0]?._id
    if (workoutId === undefined) {
      throw new Error('Nothing was logged')
    }
    const edit = { workoutId, ...run, minutes: 41 }

    await expect(
      t.withIdentity(dad).mutation(api.log.editWorkout, edit),
    ).rejects.toThrow('not in your log')
    await expect(
      asBarry.mutation(api.log.editWorkout, { ...edit, minutes: -1 }),
    ).rejects.toThrow('length')
    await expect(
      asBarry.mutation(api.log.editWorkout, { ...edit, energyKj: 90_000 }),
    ).rejects.toThrow('energy')
    await expect(
      asBarry.mutation(api.log.editWorkout, { ...edit, description: ' ' }),
    ).rejects.toThrow('Describe')

    await asBarry.mutation(api.log.editWorkout, edit)
    expect(await asBarry.query(api.days.get, { day })).toMatchObject({
      minutes: 41,
      burnedKj: run.energyKj,
    })
    const stats = await t.run((ctx) => ctx.db.query('dayStats').collect())
    expect(stats).toMatchObject([{ day, minutes: 41 }])

    await t.run((ctx) => ctx.db.patch(workoutId, { fromHealth: true }))
    await expect(asBarry.mutation(api.log.editWorkout, edit)).rejects.toThrow(
      'watch',
    )
  })

  it('removes your own memory only', async () => {
    const { t, asBarry, profileId } = await setUp()
    await t.mutation(internal.coachData.remember, {
      profileId,
      text: 'Allergic to peanuts',
    })
    const memoryId = (await asBarry.query(api.memories.list))[0]?._id
    if (memoryId === undefined) {
      throw new Error('Nothing was remembered')
    }
    await expect(
      t.withIdentity(dad).mutation(api.memories.remove, { memoryId }),
    ).rejects.toThrow('not one of your memories')
    await asBarry.mutation(api.memories.remove, { memoryId })
    expect(await asBarry.query(api.memories.list)).toEqual([])
  })
})

describe('logging a planned session', () => {
  const plannedRun = {
    kind: 'workout' as const,
    title: 'Run, 4 km easy',
    details: '',
    minutes: 25,
    energyKj: 1255,
    proteinG: 0,
  }

  it('ticks off the plan it stands for, so the day counts it once', async () => {
    const { t, profileId } = await setUp()
    await t.mutation(internal.coachData.addPlan, {
      profileId,
      day,
      ...plannedRun,
    })
    const said = await t.mutation(internal.coachData.logWorkout, {
      profileId,
      day,
      ...run,
    })

    expect(said).toContain('"Run, 4 km easy" is ticked off')
    const plans = await t.run((ctx) => ctx.db.query('plans').collect())
    expect(plans[0]?.doneAt).toBeDefined()
  })

  it('leaves a plan of another kind open', async () => {
    const { t, profileId } = await setUp()
    await t.mutation(internal.coachData.addPlan, {
      profileId,
      day,
      ...plannedRun,
      title: 'Gym, full body',
    })
    expect(
      await t.mutation(internal.coachData.logWorkout, {
        profileId,
        day,
        ...run,
      }),
    ).toBe('Workout logged.')
    const plans = await t.run((ctx) => ctx.db.query('plans').collect())
    expect(plans[0]?.doneAt).toBeUndefined()
  })

  it('does not log a session twice in one reply', async () => {
    const { t, profileId } = await setUp()
    await t.mutation(internal.coachData.addPlan, {
      profileId,
      day,
      ...plannedRun,
    })
    const planId = (await t.run((ctx) => ctx.db.query('plans').first()))?._id
    const replyId = await t.run((ctx) =>
      ctx.db.insert('messages', {
        profileId,
        day,
        role: 'assistant',
        text: '',
        status: 'pending',
      }),
    )
    await t.mutation(internal.coachData.completePlan, {
      profileId,
      planId: String(planId),
      log: true,
      today: day,
      replyId,
    })
    const said = await t.mutation(internal.coachData.logWorkout, {
      profileId,
      day,
      ...run,
      replyId,
    })

    expect(said).toContain('Not logged')
    const workouts = await t.run((ctx) => ctx.db.query('workouts').collect())
    expect(workouts).toHaveLength(1)
  })
})

describe('logging food', () => {
  it("says what is left, in the person's unit too, so the reply need not add up", async () => {
    const { t, profileId } = await setUp()
    await t.run((ctx) =>
      ctx.db.patch(profileId, {
        targetEnergyKj: 9000,
        targetProteinG: 150,
        energyUnit: 'kcal',
      }),
    )
    const said = await t.mutation(internal.coachData.logFood, {
      profileId,
      day,
      ...shake,
    })
    expect(said).toMatch(
      /Against 2026-12-11's targets: \d+ kJ \(\d+ kcal\) of energy left, 126 g protein to go/,
    )
  })
})
