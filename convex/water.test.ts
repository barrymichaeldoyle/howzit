import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const dad = { tokenIdentifier: 'https://clerk.test|dad' }
const today = '2026-12-15'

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
  const drinks = () =>
    t.run((ctx) =>
      ctx.db
        .query('drinks')
        .withIndex('by_profile_and_day', (q) => q.eq('profileId', profileId))
        .collect(),
    )
  return { t, asBarry, profileId, drinks }
}

describe('water.add', () => {
  it('adds a glass to today', async () => {
    const { asBarry, drinks } = await setUp()
    await asBarry.mutation(api.water.add, { day: today, ml: 250 })
    await asBarry.mutation(api.water.add, { day: today, ml: 500 })
    expect((await drinks()).map((drink) => drink.ml)).toEqual([250, 500])
  })

  it('takes a neighbouring day for a phone in another time zone', async () => {
    const { asBarry, drinks } = await setUp()
    await asBarry.mutation(api.water.add, { day: '2026-12-16', ml: 250 })
    expect(await drinks()).toHaveLength(1)
  })

  it('turns down a day the phone cannot be on', async () => {
    const { asBarry } = await setUp()
    await expect(
      asBarry.mutation(api.water.add, { day: '2026-12-01', ml: 250 }),
    ).rejects.toThrow('date and time')
    await expect(
      asBarry.mutation(api.water.add, { day: 'today', ml: 250 }),
    ).rejects.toThrow('date and time')
  })

  it('turns down amounts that are not a drink', async () => {
    const { asBarry, drinks } = await setUp()
    for (const ml of [0, 5, 3001, Number.NaN, Number.POSITIVE_INFINITY]) {
      await expect(
        asBarry.mutation(api.water.add, { day: today, ml }),
      ).rejects.toThrow('not an amount of water')
    }
    expect(await drinks()).toEqual([])
  })

  it('stops at a hundred drinks a day', async () => {
    const { t, asBarry, profileId, drinks } = await setUp()
    await t.run(async (ctx) => {
      for (let i = 0; i < 100; i++) {
        await ctx.db.insert('drinks', { profileId, day: today, ml: 10 })
      }
    })
    await expect(
      asBarry.mutation(api.water.add, { day: today, ml: 250 }),
    ).rejects.toThrow('a lot of water')
    expect(await drinks()).toHaveLength(100)
  })
})

describe('water.removeLast', () => {
  it('takes off the latest drink only, and nothing once empty', async () => {
    const { asBarry, drinks } = await setUp()
    await asBarry.mutation(api.water.add, { day: today, ml: 250 })
    await asBarry.mutation(api.water.add, { day: today, ml: 500 })
    await asBarry.mutation(api.water.removeLast, { day: today })
    expect((await drinks()).map((drink) => drink.ml)).toEqual([250])
    await asBarry.mutation(api.water.removeLast, { day: today })
    await asBarry.mutation(api.water.removeLast, { day: today })
    expect(await drinks()).toEqual([])
  })

  it('leaves other people and other days alone', async () => {
    const { t, asBarry, drinks } = await setUp()
    const asDad = t.withIdentity(dad)
    await asDad.mutation(api.profiles.ensure, {})
    await asBarry.mutation(api.water.add, { day: '2026-12-14', ml: 250 })
    await asDad.mutation(api.water.add, { day: today, ml: 300 })
    await asBarry.mutation(api.water.removeLast, { day: today })
    expect((await drinks()).map((drink) => drink.ml)).toEqual([250])
    const all = await t.run((ctx) => ctx.db.query('drinks').collect())
    expect(all).toHaveLength(2)
  })
})
