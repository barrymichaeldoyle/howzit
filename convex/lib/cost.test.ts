import { describe, expect, it } from 'vitest'
import { addUsage, anthropicUsage, costUsd, noUsage } from './cost'

const usage = {
  inputTokens: 10_000,
  outputTokens: 1000,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
}

describe('costUsd', () => {
  it('prices fresh input and output by model', () => {
    expect(costUsd('claude-opus-5-5', usage)).toBeCloseTo(0.06)
    expect(costUsd('claude-sonnet-5-6', usage)).toBeCloseTo(0.03)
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

  it('charges more for a cache write kept for an hour', () => {
    const long = costUsd('claude-sonnet-5-5', {
      ...usage,
      cacheReadTokens: 0,
      cacheWriteTokens: 3000,
      cacheWriteLongTokens: 2000,
    })
    // 7000 fresh at 2, 1000 written at 2.5, 2000 written at 4, 1000 out at 10.
    expect(long).toBeCloseTo(0.014 + 0.0025 + 0.008 + 0.01)
  })

  it('adds up responses, keeping hour-long writes apart', () => {
    const total = noUsage()
    addUsage(
      total,
      anthropicUsage({
        input_tokens: 10,
        output_tokens: 100,
        cache_read_input_tokens: 500,
        cache_creation_input_tokens: 2000,
        cache_creation: { ephemeral_1h_input_tokens: 1500 },
      }),
    )
    addUsage(total, anthropicUsage({ input_tokens: 5, output_tokens: 50 }))
    expect(total).toEqual({
      inputTokens: 2515,
      outputTokens: 150,
      cacheReadTokens: 500,
      cacheWriteTokens: 2000,
      cacheWriteLongTokens: 1500,
    })
  })

  it('gives no figure for a model it has no price for', () => {
    expect(costUsd('claude-next', usage)).toBeNull()
  })
})
