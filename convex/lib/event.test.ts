import { describe, expect, it } from 'vitest'
import { daysBetween } from './day'
import { countdown, distance } from './event'

const TODAY = '2026-12-12'

describe('daysBetween', () => {
  it('counts whole days across months and years', () => {
    expect(daysBetween(TODAY, TODAY)).toBe(0)
    expect(daysBetween(TODAY, '2027-01-01')).toBe(20)
    expect(daysBetween(TODAY, '2026-12-05')).toBe(-7)
  })
})

describe('countdown', () => {
  it('names today and tomorrow', () => {
    expect(countdown(TODAY, TODAY)).toBe('today')
    expect(countdown(TODAY, '2026-12-13')).toBe('tomorrow')
  })

  it('counts days for a fortnight, then weeks, then months', () => {
    expect(countdown(TODAY, '2026-12-21')).toBe('in 9 days')
    expect(countdown(TODAY, '2026-12-26')).toBe('in 2 weeks')
    expect(countdown(TODAY, '2027-01-23')).toBe('in 6 weeks')
    expect(countdown(TODAY, '2027-05-12')).toBe('in 5 months')
  })

  it('says a past event is done', () => {
    expect(countdown(TODAY, '2026-12-11')).toBe('done')
  })
})

describe('distance', () => {
  it('gives exact days, with full weeks once there are two', () => {
    expect(distance(TODAY, TODAY)).toBe('today')
    expect(distance(TODAY, '2026-12-13')).toBe('in 1 day')
    expect(distance(TODAY, '2026-12-22')).toBe('in 10 days')
    expect(distance(TODAY, '2027-01-23')).toBe('in 42 days, 6 full weeks')
  })

  it('looks back for an event that is over', () => {
    expect(distance(TODAY, '2026-12-09')).toBe('3 days ago')
  })
})
