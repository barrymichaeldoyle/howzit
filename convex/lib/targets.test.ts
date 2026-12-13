import { describe, expect, it } from 'vitest'
import type { Details } from './person'
import {
  cmToFeetInches,
  detailsProblem,
  feetInchesToCm,
  kgToLb,
  lbToKg,
} from './person'
import { computeTargets, restingEnergyKj } from './targets'

const YEAR = 2026
const man: Details = {
  sex: 'male',
  birthYear: 1991,
  heightCm: 180,
  weightKg: 85,
  activity: 'light',
  goal: 'lose',
  lifeStage: 'none',
}
const woman: Details = {
  sex: 'female',
  birthYear: 1993,
  heightCm: 165,
  weightKg: 68,
  activity: 'light',
  goal: 'maintain',
  lifeStage: 'none',
}

describe('restingEnergyKj', () => {
  it('matches Mifflin-St Jeor for a man', () => {
    // 10*85 + 6.25*180 - 5*35 + 5 = 1805 kcal
    expect(restingEnergyKj(man, YEAR)).toBeCloseTo(1805 * 4.184)
  })

  it('matches Mifflin-St Jeor for a woman', () => {
    // 10*68 + 6.25*165 - 5*33 - 161 = 1385.25 kcal
    expect(restingEnergyKj(woman, YEAR)).toBeCloseTo(1385.25 * 4.184)
  })

  it('sits between the two when sex is not given', () => {
    const unspecified = restingEnergyKj({ ...man, sex: 'unspecified' }, YEAR)
    expect(unspecified).toBeLessThan(restingEnergyKj(man, YEAR))
    expect(unspecified).toBeGreaterThan(
      restingEnergyKj({ ...man, sex: 'female' }, YEAR),
    )
  })
})

describe('computeTargets', () => {
  it('gives a 15% deficit for losing weight', () => {
    // 1805 kcal * 1.375 * 0.85 = 2109.6 kcal = 8826 kJ
    expect(computeTargets(man, YEAR)).toEqual({
      energyKj: 8800,
      proteinG: 135,
    })
  })

  it('holds maintenance and a lower protein figure', () => {
    // 1385.25 * 1.375 = 1904.7 kcal = 7969 kJ, 68 kg * 1.2 = 81.6 g
    expect(computeTargets(woman, YEAR)).toEqual({
      energyKj: 8000,
      proteinG: 80,
    })
  })

  it('adds a surplus for building muscle', () => {
    const gain = computeTargets({ ...man, goal: 'gain' }, YEAR)
    const hold = computeTargets({ ...man, goal: 'maintain' }, YEAR)
    expect(gain.energyKj).toBeGreaterThan(hold.energyKj)
  })

  it('holds maintenance with more protein when training for an event', () => {
    const train = computeTargets({ ...woman, goal: 'train' }, YEAR)
    // 68 kg * 1.4 = 95.2 g
    expect(train).toEqual({ energyKj: 8000, proteinG: 95 })
  })

  it('never sets a deficit in pregnancy', () => {
    const pregnant = computeTargets(
      { ...woman, goal: 'lose', lifeStage: 'pregnant' },
      YEAR,
    )
    expect(pregnant.energyKj).toBe(8000 + 1200)
  })

  it('softens the deficit while breastfeeding', () => {
    const feeding = computeTargets(
      { ...woman, goal: 'lose', lifeStage: 'breastfeeding' },
      YEAR,
    )
    // (7969 + 1700) * 0.9 = 8702
    expect(feeding.energyKj).toBe(8700)
    expect(feeding.energyKj).toBeGreaterThan(
      computeTargets({ ...woman, goal: 'lose' }, YEAR).energyKj,
    )
  })

  it('raises protein in pregnancy and while breastfeeding', () => {
    const feeding = computeTargets(
      { ...woman, lifeStage: 'breastfeeding' },
      YEAR,
    )
    // 68 kg * 1.3 = 88.4 g
    expect(feeding.proteinG).toBe(90)
  })

  it('does not go below the floor for a small, older, inactive person', () => {
    const small: Details = {
      sex: 'female',
      birthYear: 1946,
      heightCm: 150,
      weightKg: 45,
      activity: 'sedentary',
      goal: 'lose',
      lifeStage: 'none',
    }
    expect(computeTargets(small, YEAR).energyKj).toBe(5000)
  })

  it('does not go below resting energy', () => {
    const large: Details = { ...man, weightKg: 160, activity: 'sedentary' }
    const targets = computeTargets(large, YEAR)
    expect(targets.energyKj).toBeGreaterThanOrEqual(
      Math.floor(restingEnergyKj(large, YEAR) / 100) * 100,
    )
  })

  it('caps the weight used for protein at a BMI of 30', () => {
    const heavy = computeTargets({ ...man, weightKg: 140 }, YEAR)
    // 30 * 1.8^2 = 97.2 kg, * 1.6 = 155.5 g
    expect(heavy.proteinG).toBe(155)
  })
})

describe('detailsProblem', () => {
  it('accepts ordinary details', () => {
    expect(detailsProblem(man, YEAR)).toBeNull()
  })

  it('rejects an age out of range', () => {
    expect(detailsProblem({ ...man, birthYear: 2015 }, YEAR)).toMatch(/Age/)
    expect(detailsProblem({ ...man, birthYear: 1900 }, YEAR)).toMatch(/Age/)
    expect(detailsProblem({ ...man, birthYear: 1990.5 }, YEAR)).toMatch(/Age/)
  })

  it('rejects height and weight out of range, and NaN', () => {
    expect(detailsProblem({ ...man, heightCm: 20 }, YEAR)).toMatch(/Height/)
    expect(detailsProblem({ ...man, weightKg: 500 }, YEAR)).toMatch(/Weight/)
    expect(detailsProblem({ ...man, weightKg: Number.NaN }, YEAR)).toMatch(
      /Weight/,
    )
  })
})

describe('unit conversion', () => {
  it('converts feet and inches to centimetres and back', () => {
    expect(feetInchesToCm(5, 11)).toBeCloseTo(180.34)
    expect(cmToFeetInches(180)).toEqual({ feet: 5, inches: 11 })
    expect(cmToFeetInches(182.88)).toEqual({ feet: 6, inches: 0 })
  })

  it('converts pounds to kilograms and back', () => {
    expect(lbToKg(187)).toBeCloseTo(84.82, 1)
    expect(kgToLb(85)).toBeCloseTo(187.39, 1)
  })
})
