import { convexTest } from 'convex-test'
import { describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const today = '2026-12-11'
const shake = {
  description: 'Shake',
  energyKj: 500,
  proteinG: 24,
  source: 'estimate' as const,
}
const run = {
  kind: 'workout' as const,
  title: 'Run, 5 km easy',
  details: '',
  minutes: 30,
  energyKj: 1650,
  proteinG: 0,
}
const dinner = {
  kind: 'meal' as const,
  title: 'Dinner',
  details: 'Chicken stir-fry',
  minutes: 0,
  energyKj: 2600,
  proteinG: 40,
}

async function setUp() {
  const t = convexTest(schema, modules)
  const asBarry = t.withIdentity(barry)
  const profileId = await asBarry.mutation(api.profiles.ensure, {})
  return { t, asBarry, profileId }
}

describe('game.summary', () => {
  it('is null signed out and empty for a new profile', async () => {
    const { t, asBarry } = await setUp()
    expect(await t.query(api.game.summary, { today })).toBeNull()
    expect(await asBarry.query(api.game.summary, { today })).toMatchObject({
      days: { total: 0, thisWeek: 0, today: false },
      level: { level: 1, xp: 0 },
    })
  })

  it('follows the log as food is added, moved and removed', async () => {
    const { t, asBarry, profileId } = await setUp()
    for (const day of ['2026-12-09', '2026-12-10', today]) {
      await t.mutation(internal.coachData.logFood, {
        profileId,
        day,
        ...shake,
      })
    }
    const full = await asBarry.query(api.game.summary, { today })
    expect(full?.days).toEqual({
      total: 3,
      thisWeek: 3,
      today: true,
      last: today,
    })
    expect(full?.level.xp).toBe(30)
    expect(full?.week.map((past) => past.wins.logged)).toEqual([
      false,
      false,
      false,
      false,
      true,
      true,
      true,
    ])
    expect(full?.badges.find((b) => b.id === 'days-3')?.earned).toBe(true)

    const day = await asBarry.query(api.days.get, { day: '2026-12-10' })
    const entry = day?.entries[0]
    if (entry === undefined) {
      throw new Error('No entry')
    }
    await asBarry.mutation(api.log.removeEntry, { entryId: entry._id })
    // A gap takes one day off the count and nothing else.
    expect((await asBarry.query(api.game.summary, { today }))?.days).toEqual({
      total: 2,
      thisWeek: 2,
      today: true,
      last: today,
    })
  })

  it('counts training and weigh-ins', async () => {
    const { t, asBarry, profileId } = await setUp()
    await t.mutation(internal.coachData.logWorkout, {
      profileId,
      day: today,
      description: 'Run',
      minutes: 30,
      energyKj: 1650,
    })
    await asBarry.mutation(api.log.logWeight, { kg: 84, day: today })
    const summary = await asBarry.query(api.game.summary, { today })
    expect(summary?.today).toMatchObject({ logged: false, trained: true })
    expect(summary?.level.xp).toBe(20)
  })

  it('backfill rebuilds summaries from the log', async () => {
    const { t, asBarry, profileId } = await setUp()
    await t.run(async (ctx) => {
      await ctx.db.insert('entries', { profileId, day: today, ...shake })
    })
    expect((await asBarry.query(api.game.summary, { today }))?.days.total).toBe(
      0,
    )
    expect(await t.mutation(internal.game.backfill)).toBe('Rebuilt 1 days.')
    expect((await asBarry.query(api.game.summary, { today }))?.days.total).toBe(
      1,
    )
  })
})

describe('plans', () => {
  it('lists a range by day and ticks a plan off into the log', async () => {
    const { t, asBarry, profileId } = await setUp()
    await t.mutation(internal.coachData.addPlan, {
      profileId,
      day: today,
      ...run,
    })
    await t.mutation(internal.coachData.addPlan, {
      profileId,
      day: '2026-12-12',
      ...dinner,
    })
    const range = await asBarry.query(api.plans.range, {
      from: today,
      count: 3,
    })
    expect(range.map((day) => day.plans.length)).toEqual([1, 1, 0])
    const [first, second] = range
    const runPlan = first?.plans[0]
    const dinnerPlan = second?.plans[0]
    if (runPlan === undefined || dinnerPlan === undefined) {
      throw new Error('Plans missing')
    }

    await expect(
      asBarry.mutation(api.plans.complete, { planId: dinnerPlan._id, today }),
    ).rejects.toThrow('later day')

    await asBarry.mutation(api.plans.complete, { planId: runPlan._id, today })
    // A second tap does not log it twice.
    await asBarry.mutation(api.plans.complete, { planId: runPlan._id, today })
    const day = await asBarry.query(api.days.get, { day: today })
    expect(day?.workouts).toHaveLength(1)
    expect(day?.minutes).toBe(30)
    const summary = await asBarry.query(api.game.summary, { today })
    expect(summary?.today.trained).toBe(true)
    expect(summary?.badges.find((b) => b.id === 'plan-1')?.earned).toBe(true)
  })

  it('the coach can tick off with or without logging, and remove', async () => {
    const { t, asBarry, profileId } = await setUp()
    const added = await t.mutation(internal.coachData.addPlan, {
      profileId,
      day: today,
      ...dinner,
    })
    const planId = added.replace(/^.*id /, '').replace('.', '')
    expect(
      await t.mutation(internal.coachData.completePlan, {
        profileId,
        planId,
        log: true,
        today,
      }),
    ).toBe(
      'Ticked off and logged. Total for 2026-12-11: 2600 kJ, 40 g protein.',
    )
    expect(
      await t.mutation(internal.coachData.completePlan, {
        profileId,
        planId,
        log: true,
        today,
      }),
    ).toContain('already ticked off')
    expect(
      (await asBarry.query(api.days.get, { day: today }))?.entries[0]
        ?.description,
    ).toBe('Dinner: Chicken stir-fry')

    expect(
      await t.mutation(internal.coachData.removePlan, { profileId, planId }),
    ).toBe('Removed from the plan.')
    expect(
      await t.mutation(internal.coachData.removePlan, { profileId, planId }),
    ).toContain('No planned item')
  })

  it('refuses a plan that belongs to someone else', async () => {
    const { t, profileId } = await setUp()
    await t.mutation(internal.coachData.addPlan, {
      profileId,
      day: today,
      ...run,
    })
    const plan = await t.run((ctx) => ctx.db.query('plans').first())
    if (plan === null) {
      throw new Error('No plan')
    }
    const asDad = t.withIdentity({ tokenIdentifier: 'https://clerk.test|dad' })
    await expect(
      asDad.mutation(api.plans.remove, { planId: plan._id }),
    ).rejects.toThrow('not in your plan')
  })
})

describe('routines', () => {
  async function planned(
    asBarry: Awaited<ReturnType<typeof setUp>>['asBarry'],
  ) {
    const range = await asBarry.query(api.plans.range, {
      from: today,
      count: 15,
    })
    return range
      .filter((day) => day.plans.length > 0)
      .map((day) => `${day.day} ${day.plans.length}`)
  }

  it('fills two weeks, links an existing plan and tops up later', async () => {
    const { t, asBarry, profileId } = await setUp()
    // Already in the plan for next Friday, as a one-off.
    await t.mutation(internal.coachData.addPlan, {
      profileId,
      day: '2026-12-18',
      ...run,
    })
    const added = await t.mutation(internal.coachData.addRoutine, {
      profileId,
      weekday: 'friday',
      ...run,
      today,
    })
    expect(added).toContain('Repeats every friday')
    expect(added).toContain('2026-12-11 and 2026-12-18 and 2026-12-25')
    expect(await planned(asBarry)).toEqual([
      '2026-12-11 1',
      '2026-12-18 1',
      '2026-12-25 1',
    ])
    expect(
      await t.mutation(internal.coachData.addRoutine, {
        profileId,
        weekday: 'friday',
        ...run,
        today,
      }),
    ).toContain('Already repeats')

    // Skipping one week sticks: the daily job does not put it back.
    const range = await asBarry.query(api.plans.range, {
      from: today,
      count: 15,
    })
    const christmas = range.find((day) => day.day === '2026-12-25')?.plans[0]
    if (christmas === undefined) {
      throw new Error('Plan missing')
    }
    expect(christmas.repeats).toBe(true)
    await asBarry.mutation(api.plans.remove, { planId: christmas._id })
    vi.setSystemTime(new Date('2026-12-18T00:10:00Z'))
    await t.mutation(internal.routines.extend, { cursor: null })
    const later = await asBarry.query(api.plans.range, {
      from: '2026-12-19',
      count: 15,
    })
    expect(
      later.filter((day) => day.plans.length > 0).map((day) => day.day),
    ).toEqual(['2027-01-01'])
  })

  it('stops repeating and can clear what is upcoming', async () => {
    const { t, asBarry, profileId } = await setUp()
    const added = await t.mutation(internal.coachData.addRoutine, {
      profileId,
      weekday: 'friday',
      ...run,
      today,
    })
    const routineId = /id (\w+)\./.exec(added)?.[1] ?? ''
    const first = (
      await asBarry.query(api.plans.range, { from: today, count: 1 })
    )[0]?.plans[0]
    if (first === undefined) {
      throw new Error('Plan missing')
    }
    await asBarry.mutation(api.plans.complete, { planId: first._id, today })
    expect(
      await t.mutation(internal.coachData.removeRoutine, {
        profileId,
        routineId,
        removeUpcoming: true,
        today,
      }),
    ).toBe('It no longer repeats. Removed 2 upcoming from the plan.')
    // The one already done stays.
    expect(await planned(asBarry)).toEqual(['2026-12-11 1'])
    expect(
      await t.mutation(internal.coachData.removeRoutine, {
        profileId,
        routineId,
        removeUpcoming: false,
        today,
      }),
    ).toContain('No repeating item')
  })
})
