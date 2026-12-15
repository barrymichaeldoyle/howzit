import { convexTest } from 'convex-test'
import { describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const dad = { tokenIdentifier: 'https://clerk.test|dad' }
const token = 'ExponentPushToken[abc123]'
const reminders = { log: true, logTime: '19:30', plan: true, weighIn: true }

async function setUp() {
  const t = convexTest(schema, modules)
  const asBarry = t.withIdentity(barry)
  const profileId = await asBarry.mutation(api.profiles.ensure, {})
  await asBarry.mutation(api.profiles.setReminders, { reminders })
  const phones = () => t.run((ctx) => ctx.db.query('pushTokens').collect())
  return { t, asBarry, profileId, phones }
}

describe('push.register', () => {
  it('stores one row per phone and moves it to whoever signs in', async () => {
    const { t, asBarry, profileId, phones } = await setUp()
    await asBarry.mutation(api.push.register, { token, utcOffsetMinutes: 120 })
    await asBarry.mutation(api.push.register, { token, utcOffsetMinutes: 60 })
    expect(await phones()).toMatchObject([{ profileId, utcOffsetMinutes: 60 }])

    const asDad = t.withIdentity(dad)
    const dadId = await asDad.mutation(api.profiles.ensure, {})
    // Not his to remove while it is Barry's.
    await asDad.mutation(api.push.unregister, { token })
    expect(await phones()).toHaveLength(1)
    await asDad.mutation(api.push.register, { token, utcOffsetMinutes: 120 })
    expect(await phones()).toMatchObject([{ profileId: dadId }])
    await asDad.mutation(api.push.unregister, { token })
    expect(await phones()).toEqual([])
  })

  it('rejects junk', async () => {
    const { asBarry } = await setUp()
    await expect(
      asBarry.mutation(api.push.register, {
        token: 'nope',
        utcOffsetMinutes: 120,
      }),
    ).rejects.toThrow('push token')
  })
})

describe('push.sweep', () => {
  it('marks a phone a week after it was last open, at 18:00 its time', async () => {
    const { t, asBarry, phones } = await setUp()
    await asBarry.mutation(api.push.register, { token, utcOffsetMinutes: 120 })

    vi.setSystemTime(new Date('2026-12-18T15:00:00Z'))
    await t.mutation(internal.push.sweep, { cursor: null })
    expect((await phones())[0]?.nudgedAt).toBeUndefined()

    const due = new Date('2026-12-18T16:00:00Z')
    vi.setSystemTime(due)
    await t.mutation(internal.push.sweep, { cursor: null })
    expect((await phones())[0]?.nudgedAt).toBe(due.getTime())
  })

  it('leaves alone someone who turned the evening nudge off', async () => {
    const { t, asBarry, phones } = await setUp()
    await asBarry.mutation(api.profiles.setReminders, {
      reminders: { ...reminders, log: false },
    })
    await asBarry.mutation(api.push.register, { token, utcOffsetMinutes: 120 })
    vi.setSystemTime(new Date('2026-12-18T16:00:00Z'))
    await t.mutation(internal.push.sweep, { cursor: null })
    expect((await phones())[0]?.nudgedAt).toBeUndefined()
  })
})
