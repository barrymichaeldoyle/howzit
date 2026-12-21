import { describe, expect, it } from 'vitest'
import {
  energyFigure,
  formatEnergy,
  inUnit,
  kcalToKj,
  kjToKcal,
} from './energy'

describe('kcalToKj', () => {
  it('converts with the thermochemical calorie', () => {
    expect(kcalToKj(100)).toBeCloseTo(418.4)
  })

  it('round-trips through kjToKcal', () => {
    expect(kjToKcal(kcalToKj(523))).toBeCloseTo(523)
  })
})

describe('formatEnergy', () => {
  it('shows kilojoules as stored', () => {
    expect(formatEnergy(8400, 'kJ')).toBe('8400 kJ')
  })

  it('converts to kilocalories for display', () => {
    expect(formatEnergy(8368, 'kcal')).toBe('2000 kcal')
  })

  it('rounds to a whole number', () => {
    expect(formatEnergy(501.6, 'kJ')).toBe('502 kJ')
    expect(formatEnergy(500, 'kcal')).toBe('120 kcal')
  })

  it('formats zero', () => {
    expect(formatEnergy(0, 'kcal')).toBe('0 kcal')
  })

  it('shows the same number without the unit', () => {
    expect(energyFigure(8368, 'kcal')).toBe('2000')
    expect(energyFigure(501.6, 'kJ')).toBe('502')
  })
})

describe('inUnit', () => {
  it('leaves kilojoules alone and converts to kcal unrounded', () => {
    expect(inUnit(2928.8, 'kJ')).toBe(2928.8)
    expect(inUnit(2928.8, 'kcal')).toBeCloseTo(700, 5)
  })
})
