import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const dad = { tokenIdentifier: 'https://clerk.test|dad' }
const today = '2026-12-15'
const tomorrow = '2026-12-16'
const salad = {
  kind: 'meal' as const,
  title: 'Chicken salad',
  details: 'with feta',
  minutes: 0,
  energyKj: 2100,
  proteinG: 40,
}
const run = {
  kind: 'workout' as const,
  title: 'Run, 5 km',
  details: '',
  minutes: 30,
  energyKj: 1650,
  proteinG: 0,
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(`${today}T10:00:00Z`))
})
afterEach(() => {
  vi.useRealTimers()
})

async function setUp() {
  const t = convexTest(schema, modules)
  const asBarry = t.withIdentity(barry)
  const profileId = await asBarry.mutation(api.profiles.ensure, {})
  const plan = async (day: string, item: typeof salad | typeof run) => {
    await t.mutation(internal.coachData.addPlan, { profileId, day, ...item })
    const rows = await t.run((ctx) =>
      ctx.db
        .query('plans')
        .withIndex('by_profile_and_day', (q) =>
          q.eq('profileId', profileId).eq('day', day),
        )
        .collect(),
    )
    const last = rows.at(-1)
    if (last === undefined) {
      throw new Error('plan not saved')
    }
    return last._id
  }
  const table = (name: 'entries' | 'workouts') =>
    t.run((ctx) =>
      ctx.db
        .query(name)
        .withIndex('by_profile_and_day', (q) => q.eq('profileId', profileId))
        .collect(),
    )
  return { t, asBarry, profileId, plan, table }
}

describe('plans.range', () => {
  it('lists each day asked for, oldest first, empty days included', async () => {
    const { asBarry, plan } = await setUp()
    await plan(today, salad)
    await plan(tomorrow, run)
    await plan('2026-12-20', run)
    const days = await asBarry.query(api.plans.range, {
      from: today,
      count: 3,
    })
    expect(days.map((day) => day.day)).toEqual([today, tomorrow, '2026-12-17'])
    expect(days.map((day) => day.plans.map((p) => p.title))).toEqual([
      ['Chicken salad'],
      ['Run, 5 km'],
      [],
    ])
    expect(days[0]?.plans[0]).toMatchObject({ done: false, repeats: false })
  })

  it('checks its arguments', async () => {
    const { asBarry } = await setUp()
    await expect(
      asBarry.query(api.plans.range, { from: '15/12/2026', count: 1 }),
    ).rejects.toThrow('YYYY-MM-DD')
    for (const count of [0, 1.5, 1000]) {
      await expect(
        asBarry.query(api.plans.range, { from: today, count }),
      ).rejects.toThrow('Count must be')
    }
  })

  it('is empty for someone with no profile', async () => {
    const t = convexTest(schema, modules)
    expect(
      await t.withIdentity(dad).query(api.plans.range, {
        from: today,
        count: 1,
      }),
    ).toEqual([])
  })
})

describe('plans.get', () => {
  it('shows only your own plans', async () => {
    const { t, asBarry, plan } = await setUp()
    const planId = await plan(today, salad)
    expect(await asBarry.query(api.plans.get, { planId })).toMatchObject({
      title: 'Chicken salad',
      day: today,
      onGarmin: false,
    })
    const asDad = t.withIdentity(dad)
    await asDad.mutation(api.profiles.ensure, {})
    expect(await asDad.query(api.plans.get, { planId })).toBeNull()
  })
})

describe('plans.complete', () => {
  it('logs a meal as food once, however often it is ticked', async () => {
    const { asBarry, plan, table } = await setUp()
    const planId = await plan(today, salad)
    await asBarry.mutation(api.plans.complete, { planId, today })
    await asBarry.mutation(api.plans.complete, { planId, today })
    expect(await table('entries')).toMatchObject([
      { day: today, energyKj: 2100, proteinG: 40, source: 'estimate' },
    ])
    expect(await asBarry.query(api.plans.get, { planId })).toMatchObject({
      done: true,
    })
  })

  it('logs a session as training', async () => {
    const { asBarry, plan, table } = await setUp()
    const planId = await plan(today, run)
    await asBarry.mutation(api.plans.complete, { planId, today })
    expect(await table('workouts')).toMatchObject([
      { description: 'Run, 5 km', minutes: 30, energyKj: 1650 },
    ])
    expect(await table('entries')).toEqual([])
  })

  it('will not tick off a later day or a wrong clock', async () => {
    const { asBarry, plan, table } = await setUp()
    const planId = await plan(tomorrow, salad)
    await expect(
      asBarry.mutation(api.plans.complete, { planId, today }),
    ).rejects.toThrow('later day')
    await expect(
      asBarry.mutation(api.plans.complete, { planId, today: '2026-12-01' }),
    ).rejects.toThrow('date and time')
    expect(await table('entries')).toEqual([])
  })

  it('will not touch someone else’s plan', async () => {
    const { t, plan } = await setUp()
    const planId = await plan(today, salad)
    const asDad = t.withIdentity(dad)
    await asDad.mutation(api.profiles.ensure, {})
    await expect(
      asDad.mutation(api.plans.complete, { planId, today }),
    ).rejects.toThrow('not in your plan')
    await expect(asDad.mutation(api.plans.remove, { planId })).rejects.toThrow(
      'not in your plan',
    )
  })
})

describe('plans.remove', () => {
  it('drops the plan and leaves what it logged', async () => {
    const { asBarry, plan, table } = await setUp()
    const planId = await plan(today, salad)
    await asBarry.mutation(api.plans.complete, { planId, today })
    await asBarry.mutation(api.plans.remove, { planId })
    expect(await asBarry.query(api.plans.get, { planId })).toBeNull()
    expect(await table('entries')).toHaveLength(1)
  })
})
