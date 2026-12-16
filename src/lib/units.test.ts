import { describe, expect, it } from 'vitest'
import { regionOf, unitsFor } from './units'

describe('unitsFor', () => {
  it('starts in calories even where labels are in kilojoules', () => {
    expect(unitsFor('ZA')).toEqual({
      metric: true,
      energyUnit: 'kcal',
      labelsInKj: true,
    })
    expect(unitsFor('AU').labelsInKj).toBe(true)
  })

  it('uses pounds and feet in the United States', () => {
    expect(unitsFor('US')).toEqual({
      metric: false,
      energyUnit: 'kcal',
      labelsInKj: false,
    })
  })

  it('uses metric in most other places', () => {
    expect(unitsFor('GB').metric).toBe(true)
    expect(unitsFor('CN').labelsInKj).toBe(false)
  })

  it('falls back to metric without a region', () => {
    expect(unitsFor(null)).toEqual({
      metric: true,
      energyUnit: 'kcal',
      labelsInKj: false,
    })
  })
})

describe('regionOf', () => {
  it('finds the country in a locale tag', () => {
    expect(regionOf('en-ZA')).toBe('ZA')
    expect(regionOf('zh-Hans-CN')).toBe('CN')
    expect(regionOf('en_GB')).toBe('GB')
  })

  it('gives null when the tag has none', () => {
    expect(regionOf('en')).toBeNull()
    expect(regionOf('')).toBeNull()
  })
})
