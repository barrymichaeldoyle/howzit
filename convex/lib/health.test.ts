import { describe, expect, it } from 'vitest'
import {
  cleanHealth,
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

describe('healthParts', () => {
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
