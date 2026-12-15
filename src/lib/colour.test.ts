import { describe, expect, it } from 'vitest'
import { mixHex, rampHex } from './colour'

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

describe('rampHex', () => {
  const stops = ['#000000', '#FFFFFF', '#FF0000']

  it('lands on each stop at its place', () => {
    expect(rampHex(stops, 0)).toBe('#000000')
    expect(rampHex(stops, 0.5)).toBe('#ffffff')
    expect(rampHex(stops, 1)).toBe('#ff0000')
  })

  it('blends between neighbouring stops', () => {
    expect(rampHex(stops, 0.25)).toBe('#808080')
    expect(rampHex(stops, 0.75)).toBe('#ff8080')
  })

  it('clamps outside 0 to 1 and copes with one stop', () => {
    expect(rampHex(stops, 2)).toBe('#ff0000')
    expect(rampHex(['#123456'], 0.5)).toBe('#123456')
  })
})
