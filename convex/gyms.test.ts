import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { modules, TEST_NOW } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const dad = { tokenIdentifier: 'https://clerk.test|dad' }
const day = '2026-12-12'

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

const curls = {
  day,
  kind: 'workout' as const,
  title: 'Gym, arms',
  details:
    '1. Concentration curl: 3 x 12 at 6 kg\n2. Lateral raise: 3 x 12 at 5 kg',
  minutes: 40,
  energyKj: 800,
  proteinG: 0,
}

describe('gyms', () => {
  it('saves a gym from chat and makes the first one current', async () => {
    const { t, asBarry, profileId } = await setUp()
    const said = await t.mutation(internal.coachData.saveGym, {
      profileId,
      name: 'Home',
      unit: 'kg',
      dumbbellsKg: [5, 7.5],
      makeCurrent: false,
    })
    expect(said).toContain('Saved Home: dumbbells 5, 7.5 kg.')
    expect(said).toContain('the gym they train at now')
    const { currentId, gyms } = await asBarry.query(api.gyms.list, {})
    expect(gyms).toHaveLength(1)
    expect(currentId).toBe(gyms[0]?._id)
  })

  it('replaces a gym of the same name', async () => {
    const { t, asBarry, profileId } = await setUp()
    const save = (dumbbellsKg: number[]) =>
      t.mutation(internal.coachData.saveGym, {
        profileId,
        name: 'Home',
        unit: 'kg',
        dumbbellsKg,
        makeCurrent: true,
      })
    await save([5, 7.5])
    await save([5, 7.5, 10])
    const { gyms } = await asBarry.query(api.gyms.list, {})
    expect(gyms.map((gym) => gym.dumbbellsKg)).toEqual([[5, 7.5, 10]])
  })

  it('keeps what chat leaves out, and clears what the form empties', async () => {
    const { t, asBarry, profileId } = await setUp()
    const gymId = await asBarry.mutation(api.gyms.save, {
      name: 'Home',
      unit: 'kg',
      dumbbellsKg: [5, 7.5],
      barKg: 20,
      notes: 'Bench folds away',
      makeCurrent: true,
    })
    await t.mutation(internal.coachData.saveGym, {
      profileId,
      name: 'home',
      unit: 'kg',
      dumbbellsKg: [5, 7.5, 10],
      kettlebellsKg: [16],
      makeCurrent: false,
    })
    const after = await asBarry.query(api.gyms.list, {})
    expect(after.gyms).toHaveLength(1)
    expect(after.gyms[0]).toMatchObject({
      _id: gymId,
      dumbbellsKg: [5, 7.5, 10],
      barKg: 20,
      kettlebellsKg: [16],
      notes: 'Bench folds away',
    })
    await asBarry.mutation(api.gyms.save, {
      gymId,
      name: 'Home',
      unit: 'kg',
      dumbbellsKg: [5],
      makeCurrent: true,
    })
    const cleared = (await asBarry.query(api.gyms.list, {})).gyms[0]
    expect(cleared?.barKg).toBeUndefined()
    expect(cleared?.notes).toBeUndefined()
  })

  it('switches gyms by name, loosely', async () => {
    const { t, asBarry, profileId } = await setUp()
    for (const name of ['Home', 'Hotel gym']) {
      await t.mutation(internal.coachData.saveGym, {
        profileId,
        name,
        unit: 'kg',
        makeCurrent: false,
      })
    }
    expect(
      await t.mutation(internal.coachData.chooseGym, {
        profileId,
        name: 'the hotel',
      }),
    ).toContain('Now at Hotel gym')
    const { currentId, gyms } = await asBarry.query(api.gyms.list, {})
    expect(gyms.find((gym) => gym._id === currentId)?.name).toBe('Hotel gym')
    expect(
      await t.mutation(internal.coachData.chooseGym, {
        profileId,
        name: 'Office',
      }),
    ).toContain('No gym called Office')
  })

  it('notes a planned weight the current gym lacks, and keeps the plan', async () => {
    const { t, profileId } = await setUp()
    await t.mutation(internal.coachData.saveGym, {
      profileId,
      name: 'Home',
      unit: 'kg',
      dumbbellsKg: [5, 7.5],
      makeCurrent: true,
    })
    const said = await t.mutation(internal.coachData.addPlan, {
      profileId,
      ...curls,
    })
    expect(said).toContain('Concentration curl 6 kg: this gym has 5 or 7.5 kg')
    const plans = await t.run((ctx) => ctx.db.query('plans').collect())
    expect(plans[0]?.details).toBe(curls.details)
  })

  it('adds no note without a gym', async () => {
    const { t, profileId } = await setUp()
    const said = await t.mutation(internal.coachData.addPlan, {
      profileId,
      ...curls,
    })
    expect(said).not.toContain('this gym has')
  })

  it('gives the coach the gym and the next weights', async () => {
    const { t, profileId } = await setUp()
    await t.mutation(internal.coachData.saveGym, {
      profileId,
      name: 'Home',
      unit: 'kg',
      dumbbellsKg: [5, 7.5],
      makeCurrent: true,
    })
    const state = await t.query(internal.coachData.context, {
      profileId,
      day,
      now: TEST_NOW.getTime(),
    })
    expect(state?.gyms).toEqual([
      { name: 'Home', unit: 'kg', dumbbellsKg: [5, 7.5], current: true },
    ])
  })

  it('turns down a weight no gym has from the form', async () => {
    const { asBarry } = await setUp()
    await expect(
      asBarry.mutation(api.gyms.save, {
        name: 'Home',
        unit: 'kg',
        dumbbellsKg: [500],
        makeCurrent: true,
      }),
    ).rejects.toThrow(/dumbbells/)
  })

  it("keeps each person's gyms to themselves", async () => {
    const { t, asBarry } = await setUp()
    const asDad = t.withIdentity(dad)
    await asDad.mutation(api.profiles.ensure, {})
    const gymId = await asBarry.mutation(api.gyms.save, {
      name: 'Home',
      unit: 'kg',
      makeCurrent: true,
    })
    await expect(
      asDad.mutation(api.gyms.setCurrent, { gymId }),
    ).rejects.toThrow(/not one of yours/)
    await expect(asDad.mutation(api.gyms.remove, { gymId })).rejects.toThrow(
      /not one of yours/,
    )
    expect((await asDad.query(api.gyms.list, {})).gyms).toEqual([])
  })

  it('clears the current gym when it is removed', async () => {
    const { asBarry } = await setUp()
    const gymId = await asBarry.mutation(api.gyms.save, {
      name: 'Home',
      unit: 'kg',
      makeCurrent: true,
    })
    await asBarry.mutation(api.gyms.remove, { gymId })
    expect(await asBarry.query(api.gyms.list, {})).toEqual({
      currentId: null,
      gyms: [],
    })
  })
})
