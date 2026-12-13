import { describe, expect, it } from 'vitest'
import { cleanHealth, healthParts, sleepText } from './health'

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
