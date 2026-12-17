import { describe, expect, it } from 'vitest'
import {
  changeText,
  gramsAverage,
  summarise,
  tierFor,
  type DayTotal,
} from './progress'

const day = (date: string, over: Partial<DayTotal> = {}): DayTotal => ({
  day: date,
  energyKj: 8000,
  proteinG: 120,
  minutes: 0,
  logged: true,
  ...over,
})

describe('tierFor', () => {
  it('moves through the tiers as days build up', () => {
    expect(tierFor(0)).toBe('empty')
    expect(tierFor(1)).toBe('early')
    expect(tierFor(6)).toBe('early')
    expect(tierFor(7)).toBe('trends')
    expect(tierFor(27)).toBe('trends')
    expect(tierFor(28)).toBe('compare')
  })
})

describe('summarise', () => {
  it('averages only the days with food logged', () => {
    const summary = summarise([
      day('2026-12-10'),
      day('2026-12-11', { logged: false, energyKj: 0, proteinG: 0 }),
      day('2026-12-12', { energyKj: 10_000, proteinG: 140, minutes: 45 }),
    ])
    expect(summary).toEqual({
      logged: 2,
      energyKj: 9000,
      proteinG: 130,
      minutes: 45,
      trainedDays: 1,
    })
  })

  it('leaves out a day still being eaten when others exist', () => {
    const days = [day('2026-12-12'), day('2026-12-13', { energyKj: 2000 })]
    expect(summarise(days, '2026-12-13').energyKj).toBe(8000)
    expect(summarise([day('2026-12-13')], '2026-12-13').logged).toBe(1)
  })

  it('is all zeros for a span with nothing in it', () => {
    expect(summarise([])).toEqual({
      logged: 0,
      energyKj: 0,
      proteinG: 0,
      minutes: 0,
      trainedDays: 0,
    })
  })
})

describe('changeText', () => {
  it('says which way a figure moved', () => {
    expect(changeText(126, 120, 'g')).toBe('up 6 g')
    expect(changeText(100, 112.4, 'min')).toBe('down 12 min')
    expect(changeText(120.2, 120, 'g')).toBe('the same as the week before')
  })
})

describe('gramsAverage', () => {
  const withFibre = (
    name: string,
    fibreG: number | null,
    logged = true,
  ): DayTotal => ({
    day: name,
    energyKj: 0,
    proteinG: 0,
    fibreG,
    minutes: 0,
    logged,
  })
  const fibre = (one: DayTotal) => one.fibreG
  const enough = (grams: number) => grams >= 25

  it('averages only the days with a figure', () => {
    expect(
      gramsAverage(
        [
          withFibre('a', 20),
          withFibre('b', null),
          withFibre('c', 30),
          withFibre('d', 0, false),
        ],
        fibre,
        enough,
      ),
    ).toEqual({ average: 25, days: 2, within: 1 })
  })

  it('leaves today out while other days count', () => {
    expect(
      gramsAverage([withFibre('a', 30), withFibre('b', 4)], fibre, enough, 'b'),
    ).toEqual({ average: 30, days: 1, within: 1 })
    expect(gramsAverage([withFibre('b', 4)], fibre, enough, 'b')).toEqual({
      average: 4,
      days: 1,
      within: 0,
    })
  })

  it('is empty with nothing known', () => {
    expect(gramsAverage([withFibre('a', null)], fibre, enough)).toEqual({
      average: 0,
      days: 0,
      within: 0,
    })
  })
})
