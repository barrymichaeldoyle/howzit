import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { parsePush } from './lib/garmin'
import schema from './schema'
import { modules } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const today = '2026-12-15'
const later = Date.UTC(2027, 0, 1)

async function setUp() {
  const t = convexTest(schema, modules)
  const asBarry = t.withIdentity(barry)
  const profileId = await asBarry.mutation(api.profiles.ensure, {})
  await t.run(async (ctx) => {
    await ctx.db.insert('garminConnections', {
      profileId,
      garminUserId: 'g-barry',
      accessToken: 'access',
      refreshToken: 'refresh',
      accessExpiresAt: later,
      refreshExpiresAt: later,
      permissions: ['HEALTH_EXPORT', 'ACTIVITY_EXPORT'],
      consentedAt: 0,
    })
  })
  return { t, asBarry, profileId }
}

function ingest(
  t: Awaited<ReturnType<typeof setUp>>['t'],
  { body }: { body: unknown },
) {
  return t.mutation(internal.garmin.ingest, { push: parsePush(body) })
}

function rows(
  t: Awaited<ReturnType<typeof setUp>>['t'],
  profileId: Id<'profiles'>,
) {
  return t.run(async (ctx) => ({
    days: await ctx.db
      .query('garminDays')
      .withIndex('by_profile_and_day', (q) => q.eq('profileId', profileId))
      .collect(),
    workouts: await ctx.db
      .query('workouts')
      .withIndex('by_profile_and_day', (q) => q.eq('profileId', profileId))
      .collect(),
    connections: await ctx.db.query('garminConnections').collect(),
  }))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(`${today}T10:00:00Z`))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('garmin.ingest', () => {
  it('keeps figures from separate pushes on one day', async () => {
    const { t, asBarry, profileId } = await setUp()
    await ingest(t, {
      body: {
        dailies: [
          { userId: 'g-barry', calendarDate: today, steps: 4000 },
          { userId: 'g-somebody', calendarDate: today, steps: 9 },
        ],
      },
    })
    await ingest(t, {
      body: {
        sleeps: [
          { userId: 'g-barry', calendarDate: today, durationInSeconds: 25_200 },
        ],
        // A later daily for the same day replaces the steps.
        dailies: [{ userId: 'g-barry', calendarDate: today, steps: 6500 }],
      },
    })
    const { days } = await rows(t, profileId)
    expect(days).toHaveLength(1)
    expect(days[0]).toMatchObject({ steps: 6500, sleepMinutes: 420 })
    expect((await asBarry.query(api.days.get, { day: today }))?.health).toEqual(
      {
        activeKj: null,
        steps: 6500,
        sleepMinutes: 420,
        night: null,
        restingHr: null,
        hrvMs: null,
        usual: null,
        sources: ['Garmin'],
      },
    )
  })

  it('prefers Garmin over Apple Health where both have a figure', async () => {
    const { t, asBarry } = await setUp()
    await asBarry.mutation(api.health.connect)
    await asBarry.mutation(api.health.sync, {
      days: [{ day: today, steps: 3000, sleepMinutes: 400 }],
    })
    await ingest(t, {
      body: {
        dailies: [{ userId: 'g-barry', calendarDate: today, steps: 5000 }],
      },
    })
    expect((await asBarry.query(api.days.get, { day: today }))?.health).toEqual(
      {
        activeKj: null,
        steps: 5000,
        sleepMinutes: 400,
        night: null,
        restingHr: null,
        hrvMs: null,
        usual: null,
        sources: ['Apple Health', 'Garmin'],
      },
    )
  })

  it('takes sleep whole from one source, never field by field', async () => {
    const { t, asBarry } = await setUp()
    await asBarry.mutation(api.health.connect)
    const appleNight = {
      bedTime: '22:30',
      wakeTime: '06:30',
      awakeMinutes: 50,
      wakeCount: 3,
    }
    await asBarry.mutation(api.health.sync, {
      days: [{ day: today, sleepMinutes: 430, night: appleNight }],
    })
    const health = async () =>
      (await asBarry.query(api.days.get, { day: today }))?.health

    // Garmin with steps only leaves Apple Health's night as it was.
    await ingest(t, {
      body: {
        dailies: [{ userId: 'g-barry', calendarDate: today, steps: 5000 }],
      },
    })
    expect(await health()).toMatchObject({
      sleepMinutes: 430,
      night: appleNight,
    })

    // Garmin's total with no shape brings no Apple Health wake-ups with it.
    await ingest(t, {
      body: {
        sleeps: [
          { userId: 'g-barry', calendarDate: today, durationInSeconds: 25_200 },
        ],
      },
    })
    expect(await health()).toMatchObject({ sleepMinutes: 420, night: null })

    // Then Garmin's own night, checked on the way in.
    await ingest(t, {
      body: {
        sleeps: [
          {
            userId: 'g-barry',
            calendarDate: today,
            durationInSeconds: 25_200,
            startTimeInSeconds: Date.UTC(2026, 11, 14, 21) / 1000,
            startTimeOffsetInSeconds: 7200,
            awakeDurationInSeconds: 1800,
          },
        ],
      },
    })
    expect(await health()).toMatchObject({
      sleepMinutes: 420,
      night: { bedTime: '23:00', wakeTime: '06:30', awakeMinutes: 30 },
    })
  })

  it('adds a workout once, and not as a twin of the Apple Health one', async () => {
    const { t, asBarry, profileId } = await setUp()
    await asBarry.mutation(api.health.connect)
    await asBarry.mutation(api.health.sync, {
      days: [],
      workouts: [
        {
          id: 'HK-1',
          day: today,
          description: 'Run',
          minutes: 30,
          energyKj: 1500,
        },
      ],
    })
    const start = Date.UTC(2026, 11, 15, 6) / 1000
    const run = {
      userId: 'g-barry',
      summaryId: 'a1',
      activityType: 'RUNNING',
      startTimeInSeconds: start,
      startTimeOffsetInSeconds: 7200,
      durationInSeconds: 1800,
      activeKilocalories: 360,
      deviceName: 'Forerunner 265',
    }
    const ride = {
      ...run,
      summaryId: 'a2',
      activityType: 'CYCLING',
      durationInSeconds: 5400,
    }
    await ingest(t, { body: { activities: [run] } })
    await ingest(t, {
      body: { activities: [run, ride] },
    })
    const { workouts } = await rows(t, profileId)
    expect(
      workouts.map((one) => [one.description, one.garminDevice ?? null]),
    ).toEqual([
      ['Run', null],
      ['Ride', 'Forerunner 265'],
    ])
  })

  it('leaves days outside the last month alone', async () => {
    const { t, profileId } = await setUp()
    await ingest(t, {
      body: {
        dailies: [
          { userId: 'g-barry', calendarDate: '2026-10-01', steps: 1 },
          { userId: 'g-barry', calendarDate: '2027-01-01', steps: 1 },
        ],
      },
    })
    expect((await rows(t, profileId)).days).toEqual([])
  })

  it('forgets the connection and figures on deregistration', async () => {
    const { t, profileId } = await setUp()
    await ingest(t, {
      body: { dailies: [{ userId: 'g-barry', calendarDate: today, steps: 1 }] },
    })
    await ingest(t, {
      body: { deregistrations: [{ userId: 'g-barry' }] },
    })
    const left = await rows(t, profileId)
    expect(left.days).toEqual([])
    expect(left.connections).toEqual([])
  })

  it('records permission changes', async () => {
    const { t, asBarry } = await setUp()
    await ingest(t, {
      body: {
        userPermissionsChange: [
          { userId: 'g-barry', permissions: ['ACTIVITY_EXPORT'] },
        ],
      },
    })
    expect(await asBarry.query(api.garmin.status)).toEqual({
      connected: true,
      hasSent: false,
      sharesHealth: false,
      sharesActivities: true,
      takesWorkouts: false,
    })
  })
})

describe('garmin.shared', () => {
  const nothing = {
    sleep: null,
    steps: null,
    active: null,
    restingHr: null,
    hrv: null,
    workouts: null,
  }

  it('says when nothing has ever arrived', async () => {
    const { asBarry } = await setUp()
    expect(await asBarry.query(api.garmin.shared, { today })).toMatchObject({
      lastPushAt: null,
      sharesHealth: true,
      sharesActivities: true,
      latest: nothing,
    })
  })

  it('gives the last day of each kind and when Garmin last sent', async () => {
    const { t, asBarry } = await setUp()
    await ingest(t, {
      body: {
        dailies: [
          { userId: 'g-barry', calendarDate: '2026-12-14', steps: 4000 },
          { userId: 'g-barry', calendarDate: today, steps: 100 },
        ],
        sleeps: [
          {
            userId: 'g-barry',
            calendarDate: '2026-12-14',
            durationInSeconds: 25_200,
          },
        ],
        activities: [
          {
            userId: 'g-barry',
            summaryId: 'a1',
            activityType: 'RUNNING',
            startTimeInSeconds: Date.UTC(2026, 11, 13, 6) / 1000,
            durationInSeconds: 1800,
          },
        ],
      },
    })
    expect(await asBarry.query(api.garmin.shared, { today })).toMatchObject({
      lastPushAt: expect.any(Number),
      latest: {
        ...nothing,
        steps: today,
        sleep: '2026-12-14',
        workouts: '2026-12-13',
      },
    })
  })

  it('is null without a connection', async () => {
    const { t } = await setUp()
    const other = t.withIdentity({ tokenIdentifier: 'https://clerk.test|ann' })
    await other.mutation(api.profiles.ensure, {})
    expect(await other.query(api.garmin.shared, { today })).toBeNull()
    expect(await t.query(api.garmin.shared, { today })).toBeNull()
  })
})

const push = (steps: number): RequestInit => ({
  method: 'POST',
  body: JSON.stringify({
    dailies: [{ userId: 'g-barry', calendarDate: today, steps }],
  }),
})

describe('/garmin/push', () => {
  it('stores a push with the key and logs one without it', async () => {
    vi.stubEnv('GARMIN_PUSH_KEY', 'right')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { t, profileId } = await setUp()
    expect((await t.fetch('/garmin/push?key=wrong', push(1))).status).toBe(401)
    expect(warn).toHaveBeenCalledTimes(1)
    expect((await t.fetch('/garmin/push?key=right', push(5000))).status).toBe(
      200,
    )
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect((await rows(t, profileId)).days).toMatchObject([{ steps: 5000 }])
  })

  it('keeps a daily that carries thousands of samples', async () => {
    vi.stubEnv('GARMIN_PUSH_KEY', 'right')
    const { t, profileId } = await setUp()
    const samples = Object.fromEntries(
      Array.from({ length: 5696 }, (_, index) => [`${index * 15}`, 60]),
    )
    const { status } = await t.fetch('/garmin/push/right', {
      method: 'POST',
      body: JSON.stringify({
        dailies: [
          {
            userId: 'g-barry',
            calendarDate: today,
            steps: 5000,
            timeOffsetHeartRateSamples: samples,
          },
        ],
      }),
    })
    expect(status).toBe(200)
    // The test runtime has no field limit, so check what was handed over.
    const jobs = await t.run((ctx) =>
      ctx.db.system.query('_scheduled_functions').collect(),
    )
    expect(jobs.map((job) => job.args)).toEqual([
      [
        {
          push: {
            updates: [
              {
                userId: 'g-barry',
                days: [{ day: today, figures: { steps: 5000 } }],
                workouts: [],
                weights: [],
              },
            ],
            deregistered: [],
            permissions: [],
          },
        },
      ],
    ])
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect((await rows(t, profileId)).days).toMatchObject([{ steps: 5000 }])
  })

  it('takes the key as the end of the path', async () => {
    vi.stubEnv('GARMIN_PUSH_KEY', 'right')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { t, asBarry, profileId } = await setUp()
    for (const path of ['', '/', '/wrong', '/right/more', '/wrong?key=right']) {
      const { status } = await t.fetch(`/garmin/push${path}`, push(1))
      expect(status).toBe(401)
    }
    expect(warn).toHaveBeenCalledTimes(5)
    expect((await t.fetch('/garmin/push/right', push(5000))).status).toBe(200)
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await asBarry.query(api.garmin.status)).toMatchObject({
      hasSent: true,
    })
    expect((await rows(t, profileId)).days).toMatchObject([{ steps: 5000 }])
  })
})

describe('garmin.disconnect', () => {
  it('deletes the figures and tells Garmin', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(
      async () => new Response(null, { status: 204 }),
    )
    vi.stubGlobal('fetch', fetch)
    const { t, asBarry, profileId } = await setUp()
    await ingest(t, {
      body: { dailies: [{ userId: 'g-barry', calendarDate: today, steps: 1 }] },
    })
    await asBarry.action(api.garmin.disconnect)
    const left = await rows(t, profileId)
    expect(left.days).toEqual([])
    expect(left.connections).toEqual([])
    expect(fetch).toHaveBeenCalledWith(
      'https://apis.garmin.com/partner-gateway/rest/user/registration',
      { method: 'DELETE', headers: { Authorization: 'Bearer access' } },
    )
    expect(await asBarry.query(api.garmin.status)).toEqual({
      connected: false,
    })
  })

  it('tells Garmin when the account is deleted', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(
      async () => new Response(null, { status: 204 }),
    )
    vi.stubGlobal('fetch', fetch)
    const { t, asBarry } = await setUp()
    await asBarry.mutation(api.account.deleteEverything)
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(
      await t.run(async (ctx) => ctx.db.query('garminConnections').collect()),
    ).toEqual([])
  })
})

describe('garmin.claimStart', () => {
  it('uses a start once, and not after fifteen minutes', async () => {
    const { t, asBarry } = await setUp()
    await asBarry.mutation(internal.garmin.begin, {
      state: 'fresh',
      verifier: 'v',
    })
    expect(
      await t.mutation(internal.garmin.claimStart, { state: 'fresh' }),
    ).toMatchObject({ verifier: 'v' })
    expect(
      await t.mutation(internal.garmin.claimStart, { state: 'fresh' }),
    ).toBeNull()

    await asBarry.mutation(internal.garmin.begin, {
      state: 'stale',
      verifier: 'v',
    })
    vi.advanceTimersByTime(16 * 60 * 1000)
    expect(
      await t.mutation(internal.garmin.claimStart, { state: 'stale' }),
    ).toBeNull()
  })
})
