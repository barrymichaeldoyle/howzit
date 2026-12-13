import { describe, expect, it } from 'vitest'
import type { Details } from './person'
import {
  aimFields,
  aimLabel,
  aimOf,
  aimText,
  cmToFeetInches,
  detailsProblem,
  feetInchesToCm,
  kgToLb,
  lbToKg,
  suggestWeightGoal,
} from './person'
import { kjToKcal } from './energy'
import {
  computeTargets,
  proteinRange,
  restingEnergyKj,
  targetsProblem,
} from './targets'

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

  it('keeps the deficit and raises protein to lose weight and build muscle', () => {
    const cut = computeTargets({ ...woman, goal: 'lose', focus: [] }, YEAR)
    const recomp = computeTargets(
      { ...woman, goal: 'lose', focus: ['muscle'] },
      YEAR,
    )
    expect(recomp.energyKj).toBe(cut.energyKj)
    // 68 kg * 2 = 136 g
    expect(recomp.proteinG).toBe(135)
  })

  it('eases the deficit when losing weight with an event to train for', () => {
    const cut = computeTargets({ ...woman, goal: 'lose', focus: [] }, YEAR)
    const racing = computeTargets(
      { ...woman, goal: 'lose', focus: ['event'] },
      YEAR,
    )
    expect(racing.energyKj).toBeGreaterThan(cut.energyKj)
    expect(racing.energyKj).toBeLessThan(8000)
  })

  it('reads goals saved before the focus existed the way they were meant', () => {
    expect(computeTargets({ ...man, goal: 'gain' }, YEAR)).toEqual(
      computeTargets({ ...man, goal: 'gain', focus: ['muscle'] }, YEAR),
    )
    expect(computeTargets({ ...woman, goal: 'train' }, YEAR)).toEqual(
      computeTargets({ ...woman, goal: 'maintain', focus: ['event'] }, YEAR),
    )
  })

  it('gains weight without a muscle focus on a little less protein', () => {
    const plain = computeTargets({ ...man, goal: 'gain', focus: [] }, YEAR)
    const lifting = computeTargets(
      { ...man, goal: 'gain', focus: ['muscle'] },
      YEAR,
    )
    expect(plain.energyKj).toBe(lifting.energyKj)
    expect(plain.proteinG).toBeLessThan(lifting.proteinG)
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

  it('softens the deficit soon after a pregnancy, with no extra energy', () => {
    const recent = computeTargets(
      { ...woman, goal: 'lose', lifeStage: 'postpartum' },
      YEAR,
    )
    // 7969 * 0.9 = 7172
    expect(recent.energyKj).toBe(7200)
    expect(
      computeTargets({ ...woman, lifeStage: 'postpartum' }, YEAR).energyKj,
    ).toBe(computeTargets(woman, YEAR).energyKj)
    expect(
      suggestWeightGoal(
        { ...woman, weightKg: 90, lifeStage: 'postpartum' },
        YEAR,
      ),
    ).toEqual({ goal: 'maintain', range: null })
  })

  it('gives nobody underweight a deficit', () => {
    const thin = { ...woman, weightKg: 48 }
    expect(computeTargets({ ...thin, goal: 'lose' }, YEAR).energyKj).toBe(
      computeTargets({ ...thin, goal: 'maintain' }, YEAR).energyKj,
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

describe('aims', () => {
  it('names a weight goal and its focus together', () => {
    expect(aimLabel(aimOf({ goal: 'lose', focus: ['muscle'] }))).toBe(
      'Lose weight and build muscle',
    )
    expect(aimLabel(aimOf({ goal: 'maintain', focus: [] }))).toBe(
      'Hold my weight',
    )
    expect(aimText(aimOf({ goal: 'lose', focus: ['muscle', 'event'] }))).toBe(
      'lose weight, build muscle and train for an event',
    )
    expect(aimText(aimOf({ goal: 'maintain', focus: [] }))).toBe(
      'hold their weight',
    )
  })

  it('reads older goals as the training they implied', () => {
    expect(aimOf({ goal: 'gain' })).toEqual({
      weight: 'up',
      muscle: true,
      event: false,
    })
    expect(aimFields(aimOf({ goal: 'train' }))).toEqual({
      goal: 'maintain',
      focus: ['event'],
    })
  })
})

describe('suggestWeightGoal', () => {
  const adult = { birthYear: 1991, heightCm: 180, lifeStage: 'none' } as const

  it('gives the healthy range for the height', () => {
    // 18.5 and 25 at 1.80 m are 59.9 and 81 kg.
    expect(suggestWeightGoal({ ...adult, weightKg: 75 }, YEAR)).toEqual({
      goal: 'maintain',
      range: { minKg: 60, maxKg: 81 },
    })
  })

  it('suggests a direction outside the range', () => {
    expect(suggestWeightGoal({ ...adult, weightKg: 95 }, YEAR).goal).toBe(
      'lose',
    )
    expect(suggestWeightGoal({ ...adult, weightKg: 55 }, YEAR).goal).toBe(
      'gain',
    )
  })

  it('allows a little more weight from 65', () => {
    // 27 at 1.80 m is 87.5 kg.
    expect(
      suggestWeightGoal({ ...adult, weightKg: 85, birthYear: 1956 }, YEAR),
    ).toEqual({ goal: 'maintain', range: { minKg: 60, maxKg: 87 } })
  })

  it('never suggests losing weight in pregnancy or under 18', () => {
    expect(
      suggestWeightGoal(
        { ...adult, weightKg: 95, lifeStage: 'pregnant' },
        YEAR,
      ),
    ).toEqual({ goal: 'maintain', range: null })
    expect(
      suggestWeightGoal({ ...adult, weightKg: 95, birthYear: 2010 }, YEAR),
    ).toEqual({ goal: 'maintain', range: null })
  })
})

describe('rounding to the unit shown', () => {
  it('gives a round hundred in kilojoules or in Calories', () => {
    expect(computeTargets(man, YEAR).energyKj % 100).toBe(0)
    const inKcal = computeTargets(man, YEAR, 'kcal')
    expect(Math.round(kjToKcal(inKcal.energyKj)) % 100).toBe(0)
    // The same estimate, a rounding apart.
    expect(
      Math.abs(inKcal.energyKj - computeTargets(man, YEAR).energyKj),
    ).toBeLessThan(260)
  })

  it('accepts a worked-out Calorie target set again by hand', () => {
    for (const lifeStage of ['pregnant', 'breastfeeding'] as const) {
      const details = { ...woman, lifeStage, goal: 'lose' as const }
      const targets = computeTargets(details, YEAR, 'kcal')
      expect(targetsProblem(targets, details, YEAR)).toBeNull()
    }
  })
})

describe('proteinRange', () => {
  it('is 5 g either side of the target', () => {
    expect(proteinRange(135)).toEqual({ min: 130, max: 140 })
    expect(proteinRange(0)).toEqual({ min: 0, max: 5 })
  })
})
