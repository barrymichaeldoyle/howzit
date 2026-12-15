import { describe, expect, it } from 'vitest'
import { cleanHealth, healthParts, sleepText, usualHealth } from './health'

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
