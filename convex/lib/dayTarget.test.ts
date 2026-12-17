import { describe, expect, it } from 'vitest'
import {
  dayCreditKj,
  dayTarget,
  leftText,
  rangeText,
  usualCreditKj,
  type Session,
} from './dayTarget'
import { kcalToKj } from './energy'

const person = { averageKj: 8800, weightKg: 85 }
const hard: Session = { energyKj: 2500, minutes: 60 }
const easy: Session = { energyKj: 800, minutes: 30 }

describe('dayCreditKj', () => {
  it('gives back most of what a session burned, not all of it', () => {
    expect(dayCreditKj([hard], person)).toBe(1750)
    expect(dayCreditKj([hard, easy], person)).toBe(2310)
  })

  it('estimates a session with no energy figure from its length', () => {
    // 60 minutes at 85 kg comes to about 1430 kJ, of which 70% counts.
    expect(
      Math.round(dayCreditKj([{ energyKj: 0, minutes: 60 }], person)),
    ).toBe(1000)
    // Nothing known about it at all: a small fixed share of the average.
    expect(dayCreditKj([{ energyKj: 0, minutes: 0 }], person)).toBe(440)
  })

  it('caps what one day can add, so a wild figure cannot double it', () => {
    expect(dayCreditKj([{ energyKj: 30_000, minutes: 60 }], person)).toBe(3520)
  })
})

describe('usualCreditKj', () => {
  it('spreads recent training over the days it covers', () => {
    expect(usualCreditKj([[hard], [hard], [hard]], 7, person)).toBe(750)
    expect(usualCreditKj([], 28, person)).toBe(0)
  })
})

describe('dayTarget', () => {
  const base = {
    averageKj: 8800,
    unit: 'kJ' as const,
    floorKj: 6300,
    weightKg: 85,
  }
  // Three hard sessions a week, as in the weeks before.
  const usualKj = usualCreditKj([[hard], [hard], [hard]], 7, person)

  it('sets a hard day well above a rest day', () => {
    const rest = dayTarget({ ...base, sessions: [], usualKj })
    const trained = dayTarget({ ...base, sessions: [hard], usualKj })
    expect(rest).toMatchObject({ load: 'rest', energyKj: 8050, creditKj: 0 })
    expect(trained).toMatchObject({
      load: 'long',
      energyKj: 9800,
      creditKj: 1750,
    })
  })

  it('calls a light session a training day, not a hard one', () => {
    expect(dayTarget({ ...base, sessions: [easy], usualKj }).load).toBe(
      'training',
    )
  })

  it('lands on the average over a week trained like the ones before', () => {
    const week = [[], [hard], [], [hard], [], [hard], []]
    const total = week.reduce(
      (sum, sessions) =>
        sum + dayTarget({ ...base, sessions, usualKj }).energyKj,
      0,
    )
    expect(total / 7).toBeCloseTo(base.averageKj, 0)
  })

  it('leaves the average alone for someone who has not been training', () => {
    expect(dayTarget({ ...base, sessions: [], usualKj: 0 }).energyKj).toBe(8800)
  })

  it('limits how far below the average any day starts', () => {
    // Training every day at a high burn would otherwise take a rest day
    // down by a quarter.
    expect(dayTarget({ ...base, sessions: [], usualKj: 2400 }).energyKj).toBe(
      7480,
    )
  })

  it('gives a range a tenth either side, rounded to 100 kJ', () => {
    expect(dayTarget({ ...base, sessions: [hard], usualKj: 0 })).toMatchObject({
      energyKj: 10_550,
      minKj: 9500,
      maxKj: 11_600,
    })
  })

  it('rounds the range to 50 Calories for someone who reads Calories', () => {
    const target = dayTarget({
      averageKj: kcalToKj(2600),
      unit: 'kcal',
      sessions: [],
      usualKj: 0,
      floorKj: 6300,
    })
    expect(rangeText(target, 'kcal')).toBe('2350 to 2850 kcal')
  })

  it('never starts a day below the floor', () => {
    const target = dayTarget({
      averageKj: 5200,
      unit: 'kJ',
      sessions: [],
      usualKj: 750,
      floorKj: 5000,
    })
    expect(target.energyKj).toBe(5000)
    expect(target.minKj).toBe(5000)
  })

  it('leaves a day alone when the average is already at the floor', () => {
    const low = { unit: 'kJ' as const, sessions: [], usualKj: 750 }
    const target = dayTarget({ ...low, averageKj: 5000, floorKj: 5000 })
    expect(target.energyKj).toBe(5000)
    expect(target.minKj).toBe(5000)
    // A target set by hand under the floor is not pushed lower either.
    expect(dayTarget({ ...low, averageKj: 4500, floorKj: 5000 }).energyKj).toBe(
      4500,
    )
  })

  it('does not lower a day in pregnancy or while breastfeeding', () => {
    const steady = { ...base, steady: true, usualKj }
    expect(dayTarget({ ...steady, sessions: [] }).energyKj).toBe(8800)
    expect(dayTarget({ ...steady, sessions: [hard] }).energyKj).toBe(10_550)
  })

  it('does not lower anything when the details are unknown', () => {
    expect(
      dayTarget({ averageKj: 8800, unit: 'kJ', sessions: [], usualKj: 750 }),
    ).toEqual({
      load: 'rest',
      energyKj: 8800,
      minKj: 7900,
      maxKj: 9700,
      creditKj: 0,
    })
  })
})

describe('leftText', () => {
  it('says what is left in the person’s unit', () => {
    expect(leftText('2026-12-17', 2092, 40.4, 'kcal')).toBe(
      "Against 2026-12-17's targets: 2092 kJ (500 kcal) of energy left, 40 g protein to go. Quote these figures rather than adding up yourself.",
    )
  })

  it('says over rather than a negative left', () => {
    expect(leftText('2026-12-17', -494, -25, 'kJ')).toBe(
      "Against 2026-12-17's targets: 494 kJ over the energy target, protein target reached. Quote these figures rather than adding up yourself.",
    )
  })
})
