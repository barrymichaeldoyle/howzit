import { describe, expect, it } from 'vitest'
import { floorFrom, updateNeeded } from './release'

describe('updateNeeded', () => {
  const open = { minBuild: 0, minBundle: 0 }

  it('lets everything through with no floor', () => {
    expect(updateNeeded({ build: 11, bundle: 1 }, open)).toBe('none')
  })

  it('sends a build under the floor to the store', () => {
    const required = { minBuild: 12, minBundle: 5 }
    expect(updateNeeded({ build: 11, bundle: 1 }, required)).toBe('store')
    expect(updateNeeded({ build: 12, bundle: 5 }, required)).toBe('none')
  })

  it('replaces old JavaScript over the air', () => {
    expect(
      updateNeeded({ build: 12, bundle: 4 }, { minBuild: 12, minBundle: 5 }),
    ).toBe('bundle')
  })

  it('never blocks on a build number it cannot read', () => {
    expect(
      updateNeeded({ build: null, bundle: 1 }, { ...open, minBuild: 12 }),
    ).toBe('none')
  })
})

describe('floorFrom', () => {
  it('reads a whole number and ignores the rest', () => {
    expect(floorFrom('12')).toBe(12)
    expect(floorFrom(undefined)).toBe(0)
    expect(floorFrom('')).toBe(0)
    expect(floorFrom('soon')).toBe(0)
    expect(floorFrom('1.5')).toBe(0)
    expect(floorFrom('-3')).toBe(0)
  })
})
