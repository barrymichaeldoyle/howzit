import { describe, expect, it } from 'vitest'
import { foodGrams } from './grams'

describe('foodGrams', () => {
  it("keeps a label's tenth, with no trailing zero", () => {
    expect(foodGrams(30.4, 'label')).toBe('30.4 g')
    expect(foodGrams(0.4, 'label')).toBe('0.4 g')
    expect(foodGrams(24, 'label')).toBe('24 g')
    expect(foodGrams(23.96, 'label')).toBe('24 g')
    expect(foodGrams(0.1 + 0.2, 'label')).toBe('0.3 g')
  })

  it('rounds an estimate to a whole gram', () => {
    expect(foodGrams(23.7, 'estimate')).toBe('24 g')
    expect(foodGrams(0.6, 'estimate')).toBe('1 g')
  })

  it('does not call a trace nothing', () => {
    expect(foodGrams(0.4, 'estimate')).toBe('under 1 g')
    expect(foodGrams(0, 'estimate')).toBe('0 g')
    expect(foodGrams(0, 'label')).toBe('0 g')
  })
})
