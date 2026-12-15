import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const today = '2026-12-15'
const later = Date.UTC(2027, 0, 1)

async function setUp(permissions: string[]) {
  const t = convexTest(schema, modules)
  const asBarry = t.withIdentity(barry)
  const profileId = await asBarry.mutation(api.profiles.ensure, {})
  const planId = await t.run(async (ctx) => {
    await ctx.db.insert('garminConnections', {
      profileId,
      garminUserId: 'g-barry',
      accessToken: 'access',
      refreshToken: 'refresh',
      accessExpiresAt: later,
      refreshExpiresAt: later,
      permissions,
      consentedAt: 0,
    })
    return await ctx.db.insert('plans', {
      profileId,
      day: '2026-12-17',
      kind: 'workout',
      title: 'Upper body',
      details: '1. Bench press: 4 x 8 at 60 kg',
      minutes: 45,
      energyKj: 900,
      proteinG: 0,
    })
  })
  return { t, asBarry, planId }
}

type Call = { url: string; method: string; body: unknown }

function garmin(workoutStatus = 200): Call[] {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({
        url,
        method: init.method ?? 'GET',
        body: typeof init.body === 'string' ? JSON.parse(init.body) : null,
      })
      if (url.includes('/workoutportal/workout/v2')) {
        return new Response(JSON.stringify({ workoutId: 77 }), {
          status: workoutStatus,
        })
      }
      return new Response(JSON.stringify({ scheduleId: 5 }), { status: 200 })
    }),
  )
  return calls
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(`${today}T10:00:00Z`))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('garminWorkouts.send', () => {
  it('creates the workout and schedules it on its day', async () => {
    const { t, asBarry, planId } = await setUp(['WORKOUT_IMPORT'])
    const calls = garmin()
    await asBarry.action(api.garminWorkouts.send, { planId, today })
    expect(calls.map((call) => call.method)).toEqual(['POST', 'POST'])
    expect(calls[0]?.body).toMatchObject({
      workoutName: 'Upper body',
      sport: 'STRENGTH_TRAINING',
    })
    expect(calls[1]?.body).toEqual({ workoutId: 77, date: '2026-12-17' })
    const plan = await t.run(async (ctx) => await ctx.db.get(planId))
    expect(plan?.garminWorkoutId).toBe(77)
  })

  it('replaces the copy already on Garmin', async () => {
    const { asBarry, planId } = await setUp(['WORKOUT_IMPORT'])
    garmin()
    await asBarry.action(api.garminWorkouts.send, { planId, today })
    const calls = garmin()
    await asBarry.action(api.garminWorkouts.send, { planId, today })
    expect(calls[0]).toMatchObject({ method: 'DELETE' })
    expect(calls[0]?.url).toMatch(/\/training-api\/workout\/v2\/77$/)
  })

  it('needs the workout import permission', async () => {
    const { asBarry, planId } = await setUp(['ACTIVITY_EXPORT'])
    const calls = garmin()
    await expect(
      asBarry.action(api.garminWorkouts.send, { planId, today }),
    ).rejects.toThrow(/workout import/)
    expect(calls).toEqual([])
  })

  it('says why Garmin refused', async () => {
    const { asBarry, planId } = await setUp(['WORKOUT_IMPORT'])
    garmin(429)
    await expect(
      asBarry.action(api.garminWorkouts.send, { planId, today }),
    ).rejects.toThrow(/too many requests/)
  })

  it('takes the workout off Garmin when the plan is removed', async () => {
    const { t, asBarry, planId } = await setUp(['WORKOUT_IMPORT'])
    garmin()
    await asBarry.action(api.garminWorkouts.send, { planId, today })
    const calls = garmin()
    await asBarry.mutation(api.plans.remove, { planId })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(calls).toMatchObject([{ method: 'DELETE' }])
  })
})
