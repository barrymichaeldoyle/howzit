// US dollars per million tokens, from Anthropic's price list in November
// 2026. Check them against the current list before relying on a figure.
// A cache write is billed at 1.25 times the input price. Haiku's cache read
// price is assumed to be a tenth of its input price.
const PRICES = [
  { prefix: 'claude-opus-5-5', input: 4, output: 20, cacheRead: 0.2 },
  { prefix: 'claude-sonnet-5-5', input: 2, output: 10, cacheRead: 0.1 },
  { prefix: 'claude-haiku-5-5', input: 0.1, output: 0.5, cacheRead: 0.01 },
] as const

const CACHE_WRITE_FACTOR = 1.25

export type Usage = {
  // Every input token: fresh, written to the cache and read from it.
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

/**
 * What a reply cost, in US dollars. Null for a model with no known price,
 * so a wrong figure is never shown for one.
 */
export function costUsd(model: string, usage: Usage): number | null {
  const price = PRICES.find(({ prefix }) => model.startsWith(prefix))
  if (price === undefined) {
    return null
  }
  const fresh =
    usage.inputTokens - usage.cacheReadTokens - usage.cacheWriteTokens
  return (
    (fresh * price.input +
      usage.cacheWriteTokens * price.input * CACHE_WRITE_FACTOR +
      usage.cacheReadTokens * price.cacheRead +
      usage.outputTokens * price.output) /
    1_000_000
  )
}
