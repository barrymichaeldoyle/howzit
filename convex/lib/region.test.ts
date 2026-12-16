import { describe, expect, it } from 'vitest'

import { isRegion, regionName } from './region'

describe('isRegion', () => {
  it('takes a two-letter country code', () => {
    expect(isRegion('ZA')).toBe(true)
    expect(isRegion('GB')).toBe(true)
  })

  it('refuses anything else', () => {
    expect(isRegion('za')).toBe(false)
    expect(isRegion('ZAF')).toBe(false)
    expect(isRegion('')).toBe(false)
    expect(isRegion('en-ZA')).toBe(false)
  })
})

describe('regionName', () => {
  it('names a country', () => {
    expect(regionName('ZA')).toBe('South Africa')
    expect(regionName('GB')).toBe('United Kingdom')
  })

  it('falls back to the code for an unknown one', () => {
    expect(regionName('XX')).toBe('XX')
  })
})
