import { describe, expect, it } from 'vitest'
import { unitsFor } from './units'

describe('unitsFor', () => {
  it('starts in calories even where labels are in kilojoules', () => {
    expect(unitsFor('en-ZA')).toEqual({
      metric: true,
      energyUnit: 'kcal',
      labelsInKj: true,
    })
    expect(unitsFor('en-AU').labelsInKj).toBe(true)
  })

  it('uses pounds and feet in the United States', () => {
    expect(unitsFor('en-US')).toEqual({
      metric: false,
      energyUnit: 'kcal',
      labelsInKj: false,
    })
  })

  it('uses metric in most other places', () => {
    expect(unitsFor('en-GB').metric).toBe(true)
    expect(unitsFor('zh-Hans-CN').labelsInKj).toBe(false)
  })

  it('falls back to metric without a region', () => {
    expect(unitsFor('')).toEqual({
      metric: true,
      energyUnit: 'kcal',
      labelsInKj: false,
    })
    expect(unitsFor('en').metric).toBe(true)
  })
})
