import { describe, expect, it } from 'vitest'
import { glassesOf, isDrinkMl, STARTING, trackingOf } from './tracking'

describe('trackingOf', () => {
  it('keeps fibre and saturated fat for profiles from before the choice', () => {
    expect(trackingOf({})).toEqual({ fibre: true, satFat: true, water: false })
  })

  it('uses the choice once made', () => {
    expect(trackingOf({ tracking: STARTING })).toEqual(STARTING)
  })
})

describe('isDrinkMl', () => {
  it('takes a sip to a big bottle and nothing silly', () => {
    expect(isDrinkMl(250)).toBe(true)
    expect(isDrinkMl(1500)).toBe(true)
    expect(isDrinkMl(0)).toBe(false)
    expect(isDrinkMl(-250)).toBe(false)
    expect(isDrinkMl(50_000)).toBe(false)
    expect(isDrinkMl(Number.NaN)).toBe(false)
  })
})

describe('glassesOf', () => {
  it('counts in glasses, to the nearest half', () => {
    expect(glassesOf(0)).toBe('0 of 8 glasses')
    expect(glassesOf(750)).toBe('3 of 8 glasses')
    expect(glassesOf(330)).toBe('1.5 of 8 glasses')
  })
})
