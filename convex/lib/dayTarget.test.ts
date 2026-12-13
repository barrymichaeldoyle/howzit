import { describe, expect, it } from 'vitest'
import { dayLoad, dayTarget, rangeText } from './dayTarget'
import { kcalToKj } from './energy'

describe('dayLoad', () => {
  it('reads the day from its training', () => {
    expect(dayLoad(0, 0)).toBe('rest')
    expect(dayLoad(1, 0)).toBe('training')
    expect(dayLoad(1, 60)).toBe('training')
    expect(dayLoad(2, 90)).toBe('long')
  })
})

describe('dayTarget', () => {
  const base = { averageKj: 8800, unit: 'kJ' as const, floorKj: 6300 }

  it('puts a training day above the average and a rest day below', () => {
    expect(dayTarget({ ...base, load: 'rest' }).energyKj).toBe(8360)
    expect(dayTarget({ ...base, load: 'training' }).energyKj).toBe(9240)
    expect(dayTarget({ ...base, load: 'long' }).energyKj).toBe(9680)
  })

  it('averages out over a week of mixed days', () => {
    const week = [
      'rest',
      'training',
      'rest',
      'training',
      'rest',
      'training',
      'rest',
    ] as const
    const total = week.reduce(
      (sum, load) => sum + dayTarget({ ...base, load }).energyKj,
      0,
    )
    expect(Math.abs(total / 7 - base.averageKj)).toBeLessThan(
      base.averageKj * 0.02,
    )
  })

  it('gives a range a tenth either side, rounded to 100 kJ', () => {
    expect(dayTarget({ ...base, load: 'training' })).toMatchObject({
      minKj: 8300,
      maxKj: 10_200,
    })
  })

  it('rounds the range to 50 Calories for someone who reads Calories', () => {
    const target = dayTarget({
      averageKj: kcalToKj(2600),
      unit: 'kcal',
      load: 'training',
      floorKj: 6300,
    })
    expect(rangeText(target, 'kcal')).toBe('2450 to 3000 kcal')
  })

  it('never lowers a rest day below the floor', () => {
    const target = dayTarget({
      averageKj: 5200,
      unit: 'kJ',
      load: 'rest',
      floorKj: 5000,
    })
    expect(target.energyKj).toBe(5000)
    expect(target.minKj).toBe(5000)
  })

  it('leaves a rest day alone when the average is already at the floor', () => {
    const target = dayTarget({
      averageKj: 5000,
      unit: 'kJ',
      load: 'rest',
      floorKj: 5000,
    })
    expect(target.energyKj).toBe(5000)
    expect(target.minKj).toBe(5000)
    // A target set by hand under the floor is not pushed lower either.
    expect(
      dayTarget({ averageKj: 4500, unit: 'kJ', load: 'rest', floorKj: 5000 })
        .energyKj,
    ).toBe(4500)
  })

  it('does not lower a rest day in pregnancy or while breastfeeding', () => {
    const steady = { ...base, steady: true }
    expect(dayTarget({ ...steady, load: 'rest' }).energyKj).toBe(8800)
    expect(dayTarget({ ...steady, load: 'training' }).energyKj).toBe(9240)
  })

  it('does not lower anything when the details are unknown', () => {
    expect(dayTarget({ averageKj: 8800, unit: 'kJ', load: 'rest' })).toEqual({
      load: 'rest',
      energyKj: 8800,
      minKj: 7900,
      maxKj: 9700,
    })
  })
})
