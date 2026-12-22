import { describe, expect, it } from 'vitest'
import {
  cleanHealth,
  cleanNight,
  healthParts,
  sleepText,
  usualHealth,
  recoveryText,
} from './health'

describe('cleanHealth', () => {
  it('rounds what is plausible and drops the rest', () => {
    expect(
      cleanHealth({
        activeKj: 2300.6,
        steps: 0,
        sleepMinutes: 5000,
        restingHr: Number.NaN,
        hrvMs: 48,
      }),
    ).toEqual({ activeKj: 2301, hrvMs: 48 })
  })
})

describe('cleanNight', () => {
  const night = {
    bedTime: '23:10',
    wakeTime: '06:40',
    awakeMinutes: 80.4,
    wakeCount: 4,
  }

  it('keeps a plausible night and rounds the minutes', () => {
    expect(cleanNight(night)).toEqual({ ...night, awakeMinutes: 80 })
  })

  it('keeps zero, which means a night with no wake-ups', () => {
    expect(cleanNight({ ...night, awakeMinutes: 0, wakeCount: 0 })).toEqual({
      ...night,
      awakeMinutes: 0,
      wakeCount: 0,
    })
  })

  it('drops a night with a time that is not a clock time', () => {
    expect(cleanNight(undefined)).toBeUndefined()
    expect(cleanNight({ ...night, bedTime: '24:10' })).toBeUndefined()
    expect(cleanNight({ ...night, wakeTime: '6:40' })).toBeUndefined()
    expect(cleanNight({ ...night, awakeMinutes: -1 })).toBeUndefined()
    expect(cleanNight({ ...night, awakeMinutes: 2000 })).toBeUndefined()
  })

  it('drops a wake count past what a night can hold', () => {
    expect(cleanNight({ ...night, wakeCount: 90 })).toEqual({
      bedTime: '23:10',
      wakeTime: '06:40',
      awakeMinutes: 80,
    })
  })
})

describe('healthParts', () => {
  it('gives the shape of the night after the total', () => {
    expect(
      healthParts({
        sleepMinutes: 424,
        night: {
          bedTime: '23:10',
          wakeTime: '06:40',
          awakeMinutes: 80,
          wakeCount: 4,
        },
      }),
    ).toEqual([
      'slept 7 h 4 min, 23:10 to 06:40, awake 1 h 20 min across 4 wake-ups',
    ])
  })

  it('says what the source allows about time awake', () => {
    const night = { bedTime: '23:00', wakeTime: '07:00' }
    expect(healthParts({ night: { ...night, awakeMinutes: 25 } })).toEqual([
      '23:00 to 07:00, awake 25 min',
    ])
    expect(
      healthParts({ night: { ...night, awakeMinutes: 0, wakeCount: 0 } }),
    ).toEqual(['23:00 to 07:00, no wake-ups'])
    expect(
      healthParts({ night: { ...night, awakeMinutes: 6, wakeCount: 0 } }),
    ).toEqual(['23:00 to 07:00, awake 6 min, no wake-up of 5 min or more'])
    expect(
      healthParts({ night: { ...night, awakeMinutes: 12, wakeCount: 1 } }),
    ).toEqual(['23:00 to 07:00, awake 12 min across 1 wake-up'])
  })

  it('lists only what is known', () => {
    expect(healthParts({ steps: 8412, sleepMinutes: 400 })).toEqual([
      '8412 steps',
      'slept 6 h 40 min',
    ])
    expect(healthParts({})).toEqual([])
  })

  it('writes whole hours without minutes', () => {
    expect(sleepText(420)).toBe('7 h')
  })
})

describe('usualHealth', () => {
  it('averages each figure over the nights that have it', () => {
    expect(
      usualHealth([
        { sleepMinutes: 420, hrvMs: 100, steps: 9000 },
        { sleepMinutes: 400, hrvMs: 110 },
        { sleepMinutes: 380, hrvMs: 90 },
        { sleepMinutes: 440, hrvMs: 120, restingHr: 55 },
        { sleepMinutes: 410 },
      ]),
    ).toEqual({ nights: 5, sleepMinutes: 410, hrvMs: 105 })
  })

  it('calls nothing usual with fewer than four nights', () => {
    expect(
      usualHealth([{ sleepMinutes: 420 }, { sleepMinutes: 400 }, {}]),
    ).toBeNull()
  })
})

describe('recoveryText', () => {
  it('sets each reading against the usual', () => {
    expect(
      recoveryText({
        restingHr: 50,
        hrvMs: 64,
        usual: { restingHr: 52, hrvMs: 58 },
      }),
    ).toBe('Resting heart rate 50, usually 52. HRV 64 ms, usually 58 ms.')
  })

  it('says as usual, and leaves the usual out before there is one', () => {
    expect(
      recoveryText({ restingHr: 52, hrvMs: 64, usual: { restingHr: 52 } }),
    ).toBe('Resting heart rate 52, as usual. HRV 64 ms.')
    expect(recoveryText({ restingHr: null, hrvMs: 40, usual: null })).toBe(
      'HRV 40 ms.',
    )
  })

  it('is null with no heart figures', () => {
    expect(recoveryText({ restingHr: null, hrvMs: null, usual: null })).toBe(
      null,
    )
  })
})
