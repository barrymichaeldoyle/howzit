import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const today = '2026-12-15'

async function setUp() {
  const t = convexTest(schema, modules)
  const asBarry = t.withIdentity(barry)
  const profileId = await asBarry.mutation(api.profiles.ensure, {})
  await t.run(async (ctx) => {
    await ctx.db.patch(profileId, {
      energyUnit: 'kcal',
      targetEnergyKj: 9000,
      targetProteinG: 140,
    })
    await ctx.db.insert('entries', {
      profileId,
      day: today,
      description: 'Oats',
      energyKj: 1200,
      proteinG: 10,
      source: 'estimate',
    })
    await ctx.db.insert('entries', {
      profileId,
      day: today,
      description: 'Chicken wrap',
      energyKj: 2100,
      proteinG: 35,
      source: 'estimate',
    })
  })
  const key = await asBarry.action(api.glance.issue)
  return { t, asBarry, profileId, key }
}

function get(key: string, day = today) {
  return {
    method: 'GET',
    headers: { Authorization: `Bearer ${key}` },
    path: `/glance/today?day=${day}`,
  } as const
}

describe('glance', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-15T09:00:00'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("reads today's figures with the key", async () => {
    const { t, key } = await setUp()
    const { path, ...init } = get(key)
    const response = await t.fetch(path, init)
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body).toMatchObject({
      day: today,
      unit: 'kcal',
      eatenKj: 3300,
      proteinG: 45,
      targetProteinG: 140,
      lastFood: { description: 'Chicken wrap', energyKj: 2100 },
      latest: null,
    })
    expect(body.target.energyKj).toBeGreaterThan(0)
  })

  it('keeps only a hash of the key', async () => {
    const { t, key } = await setUp()
    const rows = await t.run((ctx) => ctx.db.query('glanceKeys').collect())
    expect(rows).toHaveLength(1)
    expect(rows[0]?.hash).not.toContain(key)
    expect(key.startsWith('hz_')).toBe(true)
  })

  it('turns away a missing or wrong key', async () => {
    const { t } = await setUp()
    expect((await t.fetch(`/glance/today?day=${today}`)).status).toBe(401)
    const { path, ...init } = get('hz_nope')
    expect((await t.fetch(path, init)).status).toBe(401)
  })

  it('stops working once revoked', async () => {
    const { t, key } = await setUp()
    await t.action(api.glance.revoke, { key })
    const { path, ...init } = get(key)
    expect((await t.fetch(path, init)).status).toBe(401)
  })

  it('rejects a day that is not a date', async () => {
    const { t, key } = await setUp()
    const { path, ...init } = get(key, 'yesterday')
    expect((await t.fetch(path, init)).status).toBe(400)
  })

  it('sends the coach a message and starts the reply', async () => {
    const { t, key, profileId } = await setUp()
    const response = await t.fetch('/glance/say', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        text: 'Had a banana',
        day: today,
        localTime: '09:00',
      }),
    })
    expect(response.status).toBe(200)
    const messages = await t.run((ctx) =>
      ctx.db
        .query('messages')
        .withIndex('by_profile', (q) => q.eq('profileId', profileId))
        .collect(),
    )
    expect(messages.map((m) => [m.role, m.status])).toEqual([
      ['user', 'done'],
      ['assistant', 'pending'],
    ])
    const { path, ...init } = get(key)
    const body = await (await t.fetch(path, init)).json()
    expect(body.latest).toMatchObject({ role: 'assistant', status: 'pending' })
  })

  it('passes on why a message was refused', async () => {
    const { t, key } = await setUp()
    const response = await t.fetch('/glance/say', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: JSON.stringify({ text: '   ', day: today, localTime: '09:00' }),
    })
    expect(response.status).toBe(422)
    expect(await response.json()).toEqual({
      error: 'Write a message or attach a photo',
    })
  })

  it('keeps a few keys per person and drops the oldest', async () => {
    const { t, asBarry } = await setUp()
    for (let i = 0; i < 5; i++) {
      await asBarry.action(api.glance.issue)
    }
    const rows = await t.run((ctx) => ctx.db.query('glanceKeys').collect())
    expect(rows).toHaveLength(4)
  })
})
