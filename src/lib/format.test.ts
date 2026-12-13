import { describe, expect, it } from 'vitest'
import { dayLabel, longDay, oneDecimal, weekdayInitial } from './format'

describe('dayLabel', () => {
  it('names the weekday and month', () => {
    expect(dayLabel('2026-12-12')).toBe('Sat 12 Dec')
    expect(dayLabel('2027-01-01')).toBe('Fri 1 Jan')
  })
})

describe('weekdayInitial', () => {
  it('gives the first letter of the weekday', () => {
    expect(weekdayInitial('2026-12-13')).toBe('S')
    expect(weekdayInitial('2026-12-14')).toBe('M')
  })
})

describe('oneDecimal', () => {
  it('rounds to one decimal and drops a trailing zero', () => {
    expect(oneDecimal(84.64)).toBe('84.6')
    expect(oneDecimal(85)).toBe('85')
    expect(oneDecimal(84.96)).toBe('85')
  })
})

describe('longDay', () => {
  it('spells the day out', () => {
    expect(longDay('2026-12-12')).toBe('Saturday 12 December')
  })
})
