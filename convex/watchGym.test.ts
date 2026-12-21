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
  const planId = await t.run(async (ctx) => {
    await ctx.db.patch(profileId, { weightKg: 80, weightUnit: 'kg' })
    return await ctx.db.insert('plans', {
      profileId,
      day: today,
      kind: 'workout',
      title: 'Legs',
      details: 'Squat: 3 x 5 at 100 kg\nRower: 5 min easy',
      minutes: 60,
      energyKj: 1500,
      proteinG: 0,
    })
  })
  const key = await asBarry.action(api.glance.issue)
  const get = async () => {
    const response = await t.fetch(`/glance/gym?day=${today}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${key}` },
    })
    return { status: response.status, body: await response.json() }
  }
  const post = async (path: string, body: unknown) => {
    const response = await t.fetch(path, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    return { status: response.status, body: await response.json() }
  }
  return { t, asBarry, profileId, planId, get, post }
}

describe('the gym session on the watch', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-15T17:00:00'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("shows today's planned session", async () => {
    const { planId, get } = await setUp()
    const { status, body } = await get()
    expect(status).toBe(200)
    expect(body.session).toMatchObject({
      planId,
      title: 'Legs',
      unit: 'kg',
      startedAt: null,
    })
    expect(
      body.session.items.map((item: { kind: string }) => item.kind),
    ).toEqual(['sets', 'cardio'])
  })

  it('saves ticked sets where the phone reads them, and starts the plan', async () => {
    const { t, asBarry, planId, get, post } = await setUp()
    const saved = await post('/glance/gym/sets', {
      today,
      planId,
      exercise: 'Squat',
      sets: [
        { weightKg: 100, reps: 5 },
        { weightKg: 102.5, reps: 4 },
      ],
    })
    expect(saved).toEqual({ status: 200, body: { ok: true } })
    const history = await asBarry.query(api.lifts.history, {})
    expect(history[0]).toMatchObject({
      exercise: 'Squat',
      weightKg: 102.5,
      reps: [5, 4],
      setWeightsKg: [100, 102.5],
    })
    const plan = await t.run((ctx) => ctx.db.get(planId))
    expect(plan?.startedAt).toBeDefined()
    const { body } = await get()
    expect(
      body.session.items[0].sets.map((set: { done: boolean }) => set.done),
    ).toEqual([true, true, false])
  })

  it('ticks a planned part off and finishes the session', async () => {
    const { t, planId, get, post } = await setUp()
    await post('/glance/gym/sets', {
      today,
      planId,
      exercise: 'Squat',
      sets: [{ weightKg: 100, reps: 5 }],
    })
    const cardio = await post('/glance/gym/cardio', {
      today,
      planId,
      name: 'Rower',
      minutes: 5,
      done: true,
    })
    expect(cardio.status).toBe(200)
    vi.advanceTimersByTime(40 * 60_000)
    const finished = await post('/glance/gym/finish', {
      today,
      planId,
      minutes: 48,
    })
    expect(finished.status).toBe(200)
    const plan = await t.run((ctx) => ctx.db.get(planId))
    expect(plan?.doneAt).toBeDefined()
    const workouts = await t.run((ctx) => ctx.db.query('workouts').collect())
    expect(workouts).toMatchObject([{ minutes: 48, gym: true }])
    // The finished session's sets are its own, so nothing is left to show.
    expect((await get()).body.session).toBeNull()
  })

  it('says what is wrong with a set it refuses', async () => {
    const { planId, post } = await setUp()
    const refused = await post('/glance/gym/sets', {
      today,
      planId,
      exercise: 'Squat',
      sets: [{ weightKg: 100, reps: 0 }],
    })
    expect(refused).toEqual({
      status: 422,
      body: { error: 'Check the sets for Squat' },
    })
    const malformed = await post('/glance/gym/sets', { today, planId })
    expect(malformed.status).toBe(400)
  })

  it('refuses a request without the key', async () => {
    const { t } = await setUp()
    const response = await t.fetch('/glance/gym/sets', {
      method: 'POST',
      body: '{}',
    })
    expect(response.status).toBe(401)
  })

  it("will not touch another person's plan", async () => {
    const { t, post } = await setUp()
    const other = await t.run(async (ctx) => {
      const someone = await ctx.db.insert('profiles', {
        tokenIdentifier: 'https://clerk.test|someone',
        energyUnit: 'kJ',
      })
      return await ctx.db.insert('plans', {
        profileId: someone,
        day: today,
        kind: 'workout',
        title: 'Arms',
        details: 'Curl: 3 x 10',
        minutes: 30,
        energyKj: 600,
        proteinG: 0,
      })
    })
    const refused = await post('/glance/gym/finish', {
      today,
      planId: other,
      minutes: 30,
    })
    expect(refused).toEqual({
      status: 422,
      body: { error: 'That is not in your plan' },
    })
  })
})
