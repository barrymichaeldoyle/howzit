import { describe, expect, it } from 'vitest'
import {
  daysEnding,
  isDay,
  localDay,
  localTime,
  mondayOf,
  shiftDay,
  weekdayOf,
} from './day'

describe('localDay', () => {
  it('pads the month and day', () => {
    expect(localDay(new Date(2026, 0, 5, 12))).toBe('2026-01-05')
  })

  it('uses local time, not UTC', () => {
    expect(localDay(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
    expect(localDay(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01')
  })
})

describe('isDay', () => {
  it('accepts a real date', () => {
    expect(isDay('2026-12-11')).toBe(true)
    expect(isDay('2028-02-29')).toBe(true)
  })

  it('rejects the wrong shape', () => {
    expect(isDay('2026-1-5')).toBe(false)
    expect(isDay('11/12/2026')).toBe(false)
    expect(isDay('')).toBe(false)
  })

  it('rejects dates that do not exist', () => {
    expect(isDay('2026-02-30')).toBe(false)
    expect(isDay('2026-13-01')).toBe(false)
  })
})

describe('localTime', () => {
  it('pads to a 24-hour HH:MM', () => {
    expect(localTime(new Date(2026, 0, 5, 7, 5))).toBe('07:05')
    expect(localTime(new Date(2026, 0, 5, 23, 59))).toBe('23:59')
    expect(localTime(new Date(2026, 0, 5, 0, 0))).toBe('00:00')
  })
})

describe('shiftDay', () => {
  it('moves across month and year ends', () => {
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28')
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftDay('2028-02-28', 1)).toBe('2028-02-29')
  })

  it('returns the same day for zero', () => {
    expect(shiftDay('2026-12-12', 0)).toBe('2026-12-12')
  })
})

describe('daysEnding', () => {
  it('lists days oldest first, ending on the given day', () => {
    expect(daysEnding('2026-12-02', 3)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ])
  })
})

describe('weekdayOf', () => {
  it('names the weekday of a day', () => {
    expect(weekdayOf('2026-12-11')).toBe('friday')
    expect(weekdayOf('2026-12-13')).toBe('sunday')
    expect(weekdayOf('2028-02-29')).toBe('tuesday')
  })
})

describe('mondayOf', () => {
  it('gives the Monday on or before a day', () => {
    expect(mondayOf('2026-12-14')).toBe('2026-12-14')
    expect(mondayOf('2026-12-13')).toBe('2026-12-07')
    expect(mondayOf('2026-12-16')).toBe('2026-12-14')
  })
})
