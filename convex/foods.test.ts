import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { modules, TEST_NOW } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const stumpi = {
  name: 'Steri Stumpi chocolate',
  serving: '350 ml bottle',
  energyKj: 1050,
  proteinG: 12,
  satFatG: 3,
  fibreG: 0,
}

beforeEach(() => {
  vi.useFakeTimers({ now: TEST_NOW })
})
afterEach(() => {
  vi.useRealTimers()
})

async function setUp() {
  const t = convexTest(schema, modules)
  const asBarry = t.withIdentity(barry)
  const profileId = await asBarry.mutation(api.profiles.ensure, {})
  return { t, asBarry, profileId }
}

describe('saved foods', () => {
  it('saves a food, shows it, and puts a corrected one in its place', async () => {
    const { t, asBarry, profileId } = await setUp()
    await t.mutation(internal.coachData.saveFood, {
      profileId,
      ...stumpi,
      replaces: [],
    })
    const [saved] = await asBarry.query(api.foods.list, {})
    expect(saved).toMatchObject({ name: stumpi.name, energyKj: 1050 })
    if (saved === undefined) {
      throw new Error('Nothing saved')
    }
    await t.mutation(internal.coachData.saveFood, {
      profileId,
      ...stumpi,
      energyKj: 1100,
      replaces: [saved._id],
    })
    const after = await asBarry.query(api.foods.list, {})
    expect(after).toHaveLength(1)
    expect(after[0]?.energyKj).toBe(1100)
  })

  it('lets the person remove a food, and only their own', async () => {
    const { t, asBarry, profileId } = await setUp()
    await t.mutation(internal.coachData.saveFood, {
      profileId,
      ...stumpi,
      replaces: [],
    })
    const [saved] = await asBarry.query(api.foods.list, {})
    if (saved === undefined) {
      throw new Error('Nothing saved')
    }
    const other = t.withIdentity({ tokenIdentifier: 'https://clerk.test|x' })
    await other.mutation(api.profiles.ensure, {})
    await expect(
      other.mutation(api.foods.remove, { foodId: saved._id }),
    ).rejects.toThrow('not one of your saved foods')
    await asBarry.mutation(api.foods.remove, { foodId: saved._id })
    expect(await asBarry.query(api.foods.list, {})).toEqual([])
  })

  it('gives the coach saved foods with their ids', async () => {
    const { t, profileId } = await setUp()
    await t.mutation(internal.coachData.saveFood, {
      profileId,
      ...stumpi,
      replaces: [],
    })
    const state = await t.query(internal.coachData.context, {
      profileId,
      day: '2026-12-11',
      now: TEST_NOW.getTime(),
    })
    expect(state?.foods).toEqual([
      expect.objectContaining({ name: stumpi.name, serving: '350 ml bottle' }),
    ])
  })

  it('keeps the label mark on a scanned photo only', async () => {
    const { t, asBarry } = await setUp()
    const at = { day: '2026-12-11', localTime: '08:15' }
    const imageId = await t.run((ctx) =>
      ctx.storage.store(new Blob(['x'], { type: 'image/jpeg' })),
    )
    await asBarry.mutation(api.messages.send, {
      text: '',
      imageId,
      scan: 'label',
      ...at,
    })
    const scanned = await t.run((ctx) =>
      ctx.db
        .query('messages')
        .filter((q) => q.eq(q.field('role'), 'user'))
        .first(),
    )
    expect(scanned?.scan).toBe('label')
  })
})
