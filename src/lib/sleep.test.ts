import { describe, expect, it } from 'vitest'
import { minutesCovered } from './sleep'

const at = (hour: number, minute = 0) => (hour * 60 + minute) * 60_000

describe('minutesCovered', () => {
  it('adds spans that do not touch', () => {
    expect(
      minutesCovered([
        { start: at(23), end: at(25) },
        { start: at(26), end: at(30) },
      ]),
    ).toBe(360)
  })

  it('counts an overlap once', () => {
    expect(
      minutesCovered([
        { start: at(23), end: at(30) },
        { start: at(24), end: at(26) },
        { start: at(29), end: at(31) },
      ]),
    ).toBe(480)
  })

  it('ignores empty and backwards spans', () => {
    expect(minutesCovered([{ start: at(5), end: at(5) }])).toBe(0)
    expect(minutesCovered([{ start: at(6), end: at(5) }])).toBe(0)
  })
})
