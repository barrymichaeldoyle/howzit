import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { modules, TEST_NOW } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const token = 'ab'.repeat(32)
const shake = {
  description: 'Shake',
  energyKj: 500,
  proteinG: 24,
  source: 'estimate' as const,
}

// Fake timers keep the push queued, so these tests never reach APNs.
beforeEach(() => {
  vi.useFakeTimers({ now: TEST_NOW })
})
afterEach(() => {
  vi.useRealTimers()
})

async function setUp() {
  const t = convexTest(schema, modules)
  const profileId = await t
    .withIdentity(barry)
    .mutation(api.profiles.ensure, {})
  return { t, profileId }
}

const tokens = (t: Awaited<ReturnType<typeof setUp>>['t']) =>
  t.run((ctx) => ctx.db.query('widgetTokens').collect())

describe('widgetPush.register', () => {
  it('stores a token once and drops it when no widgets are placed', async () => {
    const { t, profileId } = await setUp()
    const args = { profileId, token, device: 'watch' as const, sandbox: false }
    await t.mutation(internal.widgetPush.register, { ...args, widgets: 1 })
    await t.mutation(internal.widgetPush.register, { ...args, widgets: 2 })
    expect(await tokens(t)).toHaveLength(1)

    await t.mutation(internal.widgetPush.register, { ...args, widgets: 0 })
    expect(await tokens(t)).toHaveLength(0)
  })

  it('refuses a token that is not hex', async () => {
    const { t, profileId } = await setUp()
    expect(
      await t.mutation(internal.widgetPush.register, {
        profileId,
        token: 'nope',
        device: 'phone',
        sandbox: false,
        widgets: 1,
      }),
    ).toBe(false)
  })
})

describe('queueWidgetPush', () => {
  it('queues one push for a burst of food logged today', async () => {
    const { t, profileId } = await setUp()
    await t.mutation(internal.widgetPush.register, {
      profileId,
      token,
      device: 'phone',
      sandbox: false,
      widgets: 1,
    })
    const day = '2026-12-11'
    await t.mutation(internal.coachData.logFood, { profileId, day, ...shake })
    await t.mutation(internal.coachData.logFood, { profileId, day, ...shake })

    const [row] = await tokens(t)
    expect(row?.queuedAt).toBeGreaterThanOrEqual(TEST_NOW.getTime())
    const scheduled = await t.run((ctx) =>
      ctx.db.system.query('_scheduled_functions').collect(),
    )
    expect(
      scheduled.filter((job) => job.name.startsWith('widgetPushNode')),
    ).toHaveLength(1)
  })

  it('leaves the widgets alone for a day long past', async () => {
    const { t, profileId } = await setUp()
    await t.mutation(internal.widgetPush.register, {
      profileId,
      token,
      device: 'phone',
      sandbox: false,
      widgets: 1,
    })
    await t.mutation(internal.coachData.logFood, {
      profileId,
      day: '2026-11-01',
      ...shake,
    })
    const [row] = await tokens(t)
    expect(row?.queuedAt).toBeUndefined()
  })
})
