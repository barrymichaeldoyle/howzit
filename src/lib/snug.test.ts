import { describe, expect, it } from 'vitest'
import { balancedWidth, snugWidth } from './snug'

describe('snugWidth', () => {
  it('is the widest line, rounded up with room to spare', () => {
    expect(snugWidth([{ width: 200.2 }, { width: 80 }])).toBe(202)
    expect(snugWidth([])).toBe(1)
  })
})

describe('balancedWidth', () => {
  it('evens out a short last line', () => {
    expect(balancedWidth([{ width: 240 }, { width: 40 }])).toBe(157)
  })

  it('leaves one line, long text and even lines alone', () => {
    expect(balancedWidth([{ width: 240 }])).toBeNull()
    expect(
      balancedWidth([
        { width: 240 },
        { width: 240 },
        { width: 240 },
        { width: 40 },
      ]),
    ).toBeNull()
    expect(balancedWidth([{ width: 240 }, { width: 230 }])).toBeNull()
  })
})
