import { describe, expect, it } from 'vitest'
import { unitsFor } from './units'

describe('unitsFor', () => {
  it('uses kilojoules where labels do', () => {
    expect(unitsFor('en-ZA')).toEqual({ metric: true, energyUnit: 'kJ' })
    expect(unitsFor('en-AU').energyUnit).toBe('kJ')
  })

  it('uses pounds, feet and calories in the United States', () => {
    expect(unitsFor('en-US')).toEqual({ metric: false, energyUnit: 'kcal' })
  })

  it('uses metric and calories in most other places', () => {
    expect(unitsFor('en-GB')).toEqual({ metric: true, energyUnit: 'kcal' })
    expect(unitsFor('zh-Hans-CN')).toEqual({ metric: true, energyUnit: 'kcal' })
  })

  it('falls back to metric and kilojoules without a region', () => {
    expect(unitsFor('')).toEqual({ metric: true, energyUnit: 'kJ' })
    expect(unitsFor('en')).toEqual({ metric: true, energyUnit: 'kJ' })
  })
})
