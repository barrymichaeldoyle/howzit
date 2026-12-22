import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { modules, TEST_NOW } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const dad = { tokenIdentifier: 'https://clerk.test|dad' }
const day = '2026-12-11'

async function fill(t: ReturnType<typeof convexTest>, identity: typeof barry) {
  const as = t.withIdentity(identity)
  const profileId = await as.mutation(api.profiles.ensure, {})
  await t.mutation(internal.coachData.logFood, {
    profileId,
    day,
    description: 'Shake',
    energyKj: 500,
    proteinG: 24,
    source: 'estimate',
  })
  await t.mutation(internal.coachData.logWorkout, {
    profileId,
    day,
    description: 'Run',
    minutes: 30,
    energyKj: 1600,
  })
  await t.mutation(internal.coachData.remember, {
    profileId,
    text: 'Allergic to peanuts',
  })
  await t.mutation(internal.coachData.addEvent, {
    profileId,
    today: day,
    day: '2027-03-14',
    title: 'City Marathon',
    details: '',
  })
  await as.mutation(api.log.logWeight, { kg: 85, day })
  await as.mutation(api.gyms.save, {
    name: 'Home',
    unit: 'kg',
    dumbbellsKg: [5, 7.5],
    makeCurrent: true,
  })
  await as.mutation(api.exerciseNotes.set, {
    exercise: 'Leg press',
    note: 'Seat on 4',
  })
  await t.run(async (ctx) => {
    await ctx.db.insert('assistantSaves', {
      profileId,
      savedAt: Date.now(),
      notes: ['Removed a workout'],
    })
    await ctx.db.insert('messages', {
      profileId,
      day,
      role: 'assistant',
      text: 'Logged.',
      status: 'done',
      inputTokens: 5000,
      outputTokens: 300,
      cacheReadTokens: 1000,
      model: 'claude-opus-5-5',
    })
  })
  return as
}

describe('account.deleteEverything', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: TEST_NOW })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('does the same when the account is deleted at Clerk', async () => {
    vi.stubEnv('CLERK_JWT_ISSUER_DOMAIN', 'https://clerk.test')
    const t = convexTest(schema, modules)
    await fill(t, barry)
    await fill(t, dad)

    await t.mutation(internal.account.deleteForClerkUser, { userId: 'barry' })
    // Clerk may send the event twice, and the app's own delete comes first.
    await t.mutation(internal.account.deleteForClerkUser, { userId: 'barry' })
    await t.finishAllScheduledFunctions(vi.runAllTimers)

    const left = await t.run(async (ctx) => ({
      profiles: await ctx.db.query('profiles').collect(),
      entries: (await ctx.db.query('entries').collect()).length,
      memories: (await ctx.db.query('memories').collect()).length,
    }))
    expect(left.profiles.map((one) => one.tokenIdentifier)).toEqual([
      dad.tokenIdentifier,
    ])
    expect(left.entries).toBe(1)
    expect(left.memories).toBe(1)
    vi.unstubAllEnvs()
  })

  it("removes all of one person's data and nobody else's", async () => {
    const t = convexTest(schema, modules)
    const asBarry = await fill(t, barry)
    const asDad = await fill(t, dad)

    await asBarry.mutation(api.account.deleteEverything)
    await t.finishAllScheduledFunctions(vi.runAllTimers)

    const counts = await t.run(async (ctx) => ({
      profiles: (await ctx.db.query('profiles').collect()).length,
      entries: (await ctx.db.query('entries').collect()).length,
      workouts: (await ctx.db.query('workouts').collect()).length,
      weights: (await ctx.db.query('weights').collect()).length,
      memories: (await ctx.db.query('memories').collect()).length,
      events: (await ctx.db.query('events').collect()).length,
      messages: (await ctx.db.query('messages').collect()).length,
      exerciseNotes: (await ctx.db.query('exerciseNotes').collect()).length,
      gyms: (await ctx.db.query('gyms').collect()).length,
      saves: (await ctx.db.query('assistantSaves').collect()).length,
    }))
    expect(counts).toEqual({
      profiles: 1,
      entries: 1,
      workouts: 1,
      weights: 1,
      memories: 1,
      events: 1,
      messages: 1,
      exerciseNotes: 1,
      gyms: 1,
      saves: 1,
    })
    expect(await asBarry.query(api.profiles.me)).toBeNull()
    expect((await asDad.query(api.days.get, { day }))?.entries).toHaveLength(1)
  })

  it('does nothing for someone with no profile', async () => {
    const t = convexTest(schema, modules)
    await t.withIdentity(barry).mutation(api.account.deleteEverything)
    expect(await t.withIdentity(barry).query(api.profiles.me)).toBeNull()
  })
})

describe('account.usage', () => {
  it('adds up tokens per person per day', async () => {
    const t = convexTest(schema, modules)
    await fill(t, barry)
    const rows = await t.query(internal.account.usage, {})
    expect(rows).toMatchObject([
      {
        day,
        replies: 1,
        inputTokens: 5000,
        outputTokens: 300,
        cacheReadTokens: 1000,
        // 4000 fresh at 4, 1000 read at 0.2 and 300 out at 20, per million.
        costUsd: 0.0222,
      },
    ])
  })

  it('leaves out a welcome that no model wrote', async () => {
    const t = convexTest(schema, modules)
    await fill(t, barry)
    await t.run(async (ctx) => {
      const profile = await ctx.db.query('profiles').first()
      if (profile === null) {
        throw new Error('No profile')
      }
      await ctx.db.insert('messages', {
        profileId: profile._id,
        day,
        role: 'assistant',
        text: 'Welcome.',
        status: 'done',
      })
    })
    const rows = await t.query(internal.account.usage, {})
    expect(rows).toMatchObject([{ day, replies: 1, costUsd: 0.0222 }])
  })
})
