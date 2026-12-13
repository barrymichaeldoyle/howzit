import { describe, expect, it } from 'vitest'
import { costUsd } from './cost'

const usage = {
  inputTokens: 10_000,
  outputTokens: 1000,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
}

describe('costUsd', () => {
  it('prices fresh input and output by model', () => {
    expect(costUsd('claude-opus-5-5', usage)).toBeCloseTo(0.06)
    expect(costUsd('claude-sonnet-5-5', usage)).toBeCloseTo(0.03)
    expect(costUsd('claude-haiku-5-5', usage)).toBeCloseTo(0.0015)
  })

  it('charges less for cache reads and more for cache writes', () => {
    const cached = costUsd('claude-opus-5-5', {
      ...usage,
      cacheReadTokens: 4000,
      cacheWriteTokens: 2000,
    })
    // 4000 fresh at 4, 2000 written at 5, 4000 read at 0.2, 1000 out at 20.
    expect(cached).toBeCloseTo(0.016 + 0.01 + 0.0008 + 0.02)
  })

  it('gives no figure for a model it has no price for', () => {
    expect(costUsd('claude-next', usage)).toBeNull()
  })
})
