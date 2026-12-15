import { describe, expect, it } from 'vitest'
import { BACK, FRONT, mirrorPath, SILHOUETTE } from './body-paths'

describe('mirrorPath', () => {
  it('flips every x about the middle and keeps every y', () => {
    expect(mirrorPath('M60 10 L80.5 20 C90 30 95 40 100 50 Z')).toBe(
      'M140 10 L119.5 20 C110 30 105 40 100 50 Z',
    )
  })

  it('refuses commands it cannot flip', () => {
    expect(() => mirrorPath('M0 0 H10')).toThrow('"H"')
  })
})

describe('the figure', () => {
  it('draws the outline as two halves meeting in the middle', () => {
    expect(SILHOUETTE.match(/M/g)).toHaveLength(2)
  })

  it('gives every part a distinct outline, since it is the key', () => {
    for (const parts of [FRONT, BACK]) {
      const outlines = parts.map((part) => part.d)
      expect(new Set(outlines).size).toBe(outlines.length)
    }
  })
})
