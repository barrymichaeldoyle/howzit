import { describe, expect, it } from 'vitest'
import { watchText } from './glance'

describe('watchText', () => {
  it('turns list markers into bullets and drops quote and bold markers', () => {
    expect(
      watchText(
        '## Plan\n- Now: **yoghurt**\n* Later: milk\n\n> Tip: eat early',
      ),
    ).toBe('Plan\n• Now: yoghurt\n• Later: milk\n\nTip: eat early')
  })

  it('leaves a hyphen inside a line alone', () => {
    expect(watchText('A 5-minute walk')).toBe('A 5-minute walk')
  })
})
