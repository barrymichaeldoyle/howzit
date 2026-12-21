import { describe, expect, it } from 'vitest'
import { dayHeading, headingAbove, messageTime } from './chat-time'

// Local times, so the tests hold in any time zone.
const at = (
  year: number,
  month: number,
  day: number,
  hours = 12,
  minutes = 0,
) => new Date(year, month - 1, day, hours, minutes).getTime()

describe('messageTime', () => {
  it('shows a 24-hour clock with two-digit hours', () => {
    expect(messageTime(at(2026, 12, 21, 14, 32), true)).toBe('14:32')
    expect(messageTime(at(2026, 12, 21, 7, 5), true)).toBe('07:05')
    expect(messageTime(at(2026, 12, 21, 0, 0), true)).toBe('00:00')
  })

  it('shows a 12-hour clock with am and pm', () => {
    expect(messageTime(at(2026, 12, 21, 14, 32), false)).toBe('2:32 pm')
    expect(messageTime(at(2026, 12, 21, 7, 5), false)).toBe('7:05 am')
    expect(messageTime(at(2026, 12, 21, 0, 10), false)).toBe('12:10 am')
    expect(messageTime(at(2026, 12, 21, 12, 0), false)).toBe('12:00 pm')
  })
})

describe('dayHeading', () => {
  const today = '2026-12-21'

  it('names today and yesterday', () => {
    expect(dayHeading(at(2026, 12, 21, 0, 1), today)).toBe('Today')
    expect(dayHeading(at(2026, 12, 21, 23, 59), today)).toBe('Today')
    expect(dayHeading(at(2026, 12, 20, 23, 59), today)).toBe('Yesterday')
  })

  it('names the weekday within the last week', () => {
    expect(dayHeading(at(2026, 12, 19), today)).toBe('Saturday')
    expect(dayHeading(at(2026, 12, 15), today)).toBe('Tuesday')
  })

  it('gives a date from a week back', () => {
    expect(dayHeading(at(2026, 12, 14), today)).toBe('Mon 14 Dec')
  })

  it('adds the year to a date in another year', () => {
    expect(dayHeading(at(2025, 12, 14), today)).toBe('Sun 14 Dec 2025')
    expect(dayHeading(at(2026, 12, 30), '2027-01-02')).toBe('Wednesday')
  })

  it('gives a date for a day after today, from a clock set wrong', () => {
    expect(dayHeading(at(2026, 12, 23), today)).toBe('Wed 23 Dec')
  })
})

describe('headingAbove', () => {
  const today = '2026-12-21'

  it('heads the first message in the chat', () => {
    expect(headingAbove(at(2026, 12, 21, 9), undefined, today)).toBe('Today')
  })

  it('leaves out the heading within one day', () => {
    expect(
      headingAbove(at(2026, 12, 21, 9), at(2026, 12, 21, 0, 5), today),
    ).toBeNull()
  })

  it('heads a message on a new day', () => {
    expect(
      headingAbove(at(2026, 12, 21, 0, 5), at(2026, 12, 20, 23, 55), today),
    ).toBe('Today')
  })
})

describe('a message the server sent without a time', () => {
  // An app update can reach a phone before the server that sends `at`.
  const missing = undefined as unknown as number

  it('shows no time', () => {
    expect(messageTime(missing, true)).toBeNull()
    expect(messageTime(Number.NaN, false)).toBeNull()
  })

  it('shows no heading', () => {
    expect(headingAbove(missing, undefined, '2026-12-21')).toBeNull()
  })

  it('still heads a timed message after an untimed one', () => {
    expect(headingAbove(at(2026, 12, 21, 9), missing, '2026-12-21')).toBe(
      'Today',
    )
  })
})
