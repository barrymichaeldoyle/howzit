import { describe, expect, it } from 'vitest'
import {
  bodyWeight,
  bodyWeightText,
  heightText,
  liftWeight,
  toKg,
  unitOf,
} from './weight'

describe('weight units', () => {
  it('reads kilograms for profiles that never chose', () => {
    expect(unitOf({})).toBe('kg')
    expect(unitOf(null)).toBe('kg')
    expect(unitOf({ weightUnit: 'lb' })).toBe('lb')
  })

  it('shows body weight to one decimal in either unit', () => {
    expect(bodyWeightText(72.44, 'kg')).toBe('72.4 kg')
    expect(bodyWeightText(72.5747792, 'lb')).toBe('160 lb')
    expect(bodyWeight(toKg(160, 'lb'), 'lb')).toBe(160)
  })

  it('keeps plate-sized steps in lifts', () => {
    expect(liftWeight(61.25, 'kg')).toBe(61.25)
    expect(liftWeight(toKg(132.5, 'lb'), 'lb')).toBe(132.5)
    expect(liftWeight(61.23, 'lb')).toBe(135)
  })

  it('gives height in feet beside pounds', () => {
    expect(heightText(178, 'kg')).toBe('178 cm')
    expect(heightText(178, 'lb')).toBe('5 ft 10 in')
  })
})
