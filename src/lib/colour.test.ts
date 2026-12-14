import { describe, expect, it } from 'vitest'
import { mixHex } from './colour'

describe('mixHex', () => {
  it('keeps the start at 0 and reaches the end at 1', () => {
    expect(mixHex('#FF5A0A', '#000000', 0)).toBe('#ff5a0a')
    expect(mixHex('#FF5A0A', '#000000', 1)).toBe('#000000')
  })

  it('goes halfway at a half', () => {
    expect(mixHex('#FFFFFF', '#000000', 0.5)).toBe('#808080')
  })

  it('clamps outside 0 to 1', () => {
    expect(mixHex('#102030', '#FFFFFF', -1)).toBe('#102030')
  })
})
