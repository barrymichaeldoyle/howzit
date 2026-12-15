import { describe, expect, it } from 'vitest'
import { fibreMeter, satFatMeter } from './nutrients'

describe('satFatMeter', () => {
  it('fills towards the limit and says to stay under it', () => {
    const meter = satFatMeter(4.4)
    expect(meter).toMatchObject({ grams: 4, note: 'Keep under 20 g' })
    expect(meter.fill).toBeCloseTo(0.22)
  })

  it('is full at the limit without calling it over', () => {
    expect(satFatMeter(20.2)).toMatchObject({
      grams: 20,
      fill: 1,
      note: 'Keep under 20 g',
    })
  })

  it('says by how much the limit is passed', () => {
    expect(satFatMeter(26)).toEqual({
      grams: 26,
      fill: 1,
      note: '6 g over the 20 g limit',
    })
  })
})

describe('fibreMeter', () => {
  it('starts empty and gives the aim', () => {
    expect(fibreMeter(0)).toEqual({
      grams: 0,
      fill: 0,
      note: 'Aim for 25 to 30 g',
    })
  })

  it('fills towards the bottom of the aim', () => {
    expect(fibreMeter(12.5).fill).toBe(0.5)
  })

  it('says when the aim is reached', () => {
    expect(fibreMeter(31)).toMatchObject({ fill: 1, note: 'Aim reached' })
  })
})
