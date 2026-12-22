import { describe, expect, it } from 'vitest'
import { togetherLine } from './together'

const ALL = { fibre: true, satFat: true, water: false }
const NONE = { fibre: false, satFat: false, water: false }

const eggs = {
  energyKj: 700,
  proteinG: 12,
  fibreG: 0,
  satFatG: 3.2,
  estimate: true,
}
const toast = {
  energyKj: 400,
  proteinG: 4,
  fibreG: 2.4,
  satFatG: 0.4,
  estimate: false,
}

describe('togetherLine', () => {
  it('adds fibre and saturated fat for someone who tracks them', () => {
    expect(togetherLine([eggs, toast], 'kJ', ALL)).toBe(
      'Together: about 1100 kJ, 16 g protein, 2 g fibre and 4 g saturated fat',
    )
  })

  it('keeps to energy and protein for someone who does not', () => {
    expect(togetherLine([eggs, toast], 'kJ', NONE)).toBe(
      'Together: about 1100 kJ and 16 g protein',
    )
    expect(togetherLine([eggs, toast], 'kJ', undefined)).toBe(
      'Together: about 1100 kJ and 16 g protein',
    )
  })

  it('leaves out a figure that one of the foods lacks', () => {
    // One figure null, the other absent, as from an older server.
    const older = { energyKj: 400, proteinG: 4, fibreG: null, estimate: false }
    expect(togetherLine([eggs, older], 'kJ', ALL)).toBe(
      'Together: about 1100 kJ and 16 g protein',
    )
    const noSatFat = { ...toast, satFatG: null }
    expect(togetherLine([eggs, noSatFat], 'kJ', ALL)).toBe(
      'Together: about 1100 kJ, 16 g protein and 2 g fibre',
    )
  })

  it('drops "about" when every food is from a label', () => {
    expect(togetherLine([toast, toast], 'kJ', NONE)).toBe(
      'Together: 800 kJ and 8 g protein',
    )
  })
})
