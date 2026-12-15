import { describe, expect, it } from 'vitest'
import {
  activityName,
  authUrl,
  deviceDay,
  parsePush,
  parseTokens,
  pkceChallenge,
  randomToken,
} from './garmin'

describe('parsePush', () => {
  it('reads dailies, sleep and HRV into day figures', () => {
    const push = parsePush({
      dailies: [
        {
          userId: 'u1',
          summaryId: 'd1',
          calendarDate: '2026-12-14',
          steps: 9120,
          activeKilocalories: 500,
          restingHeartRateInBeatsPerMinute: 54,
        },
      ],
      sleeps: [
        { userId: 'u1', calendarDate: '2026-12-14', durationInSeconds: 25_200 },
      ],
      hrv: [{ userId: 'u1', calendarDate: '2026-12-14', lastNightAvg: 44 }],
    })
    expect(push.updates).toEqual([
      {
        userId: 'u1',
        days: [
          {
            day: '2026-12-14',
            figures: { activeKj: 2092, steps: 9120, restingHr: 54 },
          },
          { day: '2026-12-14', figures: { sleepMinutes: 420 } },
          { day: '2026-12-14', figures: { hrvMs: 44 } },
        ],
        workouts: [],
        weights: [],
      },
    ])
  })

  it('reads activities on the device day, with Garmin ids kept apart', () => {
    const push = parsePush({
      activities: [
        {
          userId: 'u1',
          summaryId: '5001968355',
          activityType: 'TRAIL_RUNNING',
          // 23:30 UTC on the 13th is 01:30 on the 14th at UTC+2.
          startTimeInSeconds: Date.UTC(2026, 11, 13, 23, 30) / 1000,
          startTimeOffsetInSeconds: 7200,
          durationInSeconds: 1830,
          activeKilocalories: 300,
        },
      ],
    })
    expect(push.updates[0]?.workouts).toEqual([
      {
        id: 'garmin:5001968355',
        day: '2026-12-14',
        description: 'Trail run',
        minutes: 31,
        energyKj: 1255,
      },
    ])
  })

  it('reads weigh-ins in kilograms', () => {
    const push = parsePush({
      bodyComps: [
        {
          userId: 'u1',
          measurementTimeInSeconds: Date.UTC(2026, 11, 14, 6) / 1000,
          measurementTimeOffsetInSeconds: 7200,
          weightInGrams: 75_450,
        },
      ],
    })
    expect(push.updates[0]?.weights).toEqual([{ day: '2026-12-14', kg: 75.45 }])
  })

  it('groups records by user', () => {
    const push = parsePush({
      dailies: [
        { userId: 'u1', calendarDate: '2026-12-14', steps: 1 },
        { userId: 'u2', calendarDate: '2026-12-14', steps: 2 },
        { userId: 'u1', calendarDate: '2026-12-13', steps: 3 },
      ],
    })
    expect(push.updates.map((update) => update.userId)).toEqual(['u1', 'u2'])
    expect(push.updates[0]?.days).toHaveLength(2)
  })

  it('reads deregistrations and permission changes', () => {
    const push = parsePush({
      deregistrations: [{ userId: 'u1' }, { nobody: true }],
      userPermissionsChange: [
        { userId: 'u2', permissions: ['HEALTH_EXPORT', 7] },
      ],
    })
    expect(push.deregistered).toEqual(['u1'])
    expect(push.permissions).toEqual([
      { userId: 'u2', permissions: ['HEALTH_EXPORT'] },
    ])
    expect(push.updates).toEqual([])
  })

  it('drops records it cannot place', () => {
    const push = parsePush({
      dailies: [
        { calendarDate: '2026-12-14', steps: 5 },
        { userId: 'u1', calendarDate: 'yesterday', steps: 5 },
        { userId: 'u1', calendarDate: '2026-12-14', steps: 'many' },
        'nonsense',
      ],
      activities: [{ userId: 'u1', summaryId: 'a', durationInSeconds: 60 }],
    })
    expect(push.updates).toEqual([
      {
        userId: 'u1',
        days: [{ day: '2026-12-14', figures: {} }],
        workouts: [],
        weights: [],
      },
    ])
  })

  it('ignores a body that is not an object', () => {
    expect(parsePush(null).updates).toEqual([])
    expect(parsePush([1, 2]).updates).toEqual([])
  })
})

describe('activityName', () => {
  it('names known types and tidies the rest', () => {
    expect(activityName('CYCLING')).toBe('Ride')
    expect(activityName('BACKCOUNTRY_SKIING')).toBe('Backcountry skiing')
    expect(activityName('')).toBe('Workout')
  })
})

describe('deviceDay', () => {
  it('needs a start time', () => {
    expect(deviceDay({})).toBeUndefined()
    expect(deviceDay({ startTimeInSeconds: 0 })).toBe('1970-01-01')
  })
})

describe('PKCE', () => {
  it('matches the RFC 7636 example', async () => {
    expect(
      await pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),
    ).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
  })

  it('makes URL-safe random tokens', () => {
    const token = randomToken()
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(randomToken()).not.toBe(token)
  })

  it('builds the consent URL', () => {
    const url = new URL(
      authUrl({
        clientId: 'client',
        challenge: 'challenge',
        redirectUri: 'https://example.com/garmin/callback',
        state: 'state',
      }),
    )
    expect(url.origin + url.pathname).toBe(
      'https://connect.garmin.com/oauth2Confirm',
    )
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: 'code',
      client_id: 'client',
      code_challenge: 'challenge',
      code_challenge_method: 'S256',
      redirect_uri: 'https://example.com/garmin/callback',
      state: 'state',
    })
  })
})

describe('parseTokens', () => {
  it('reads tokens and expires them ten minutes early', () => {
    expect(
      parseTokens(
        {
          access_token: 'a',
          refresh_token: 'r',
          expires_in: 86_400,
          refresh_token_expires_in: 7_775_998,
        },
        1000,
      ),
    ).toEqual({
      accessToken: 'a',
      refreshToken: 'r',
      accessExpiresAt: 1000 + 85_800_000,
      refreshExpiresAt: 1000 + 7_775_398_000,
    })
  })

  it('refuses a reply without tokens', () => {
    expect(parseTokens({ error: 'invalid_grant' }, 0)).toBeNull()
    expect(parseTokens('nope', 0)).toBeNull()
  })
})
