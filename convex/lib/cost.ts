// US dollars per million tokens, from Anthropic's price list in December
// 2026. Check them against the current list before relying on a figure.
// A cache write is billed at 1.25 times the input price when it lasts five
// minutes and twice it when it lasts an hour. Haiku's cache read price is
// assumed to be a tenth of its input price.
const PRICES = [
  { prefix: 'claude-opus-5-5', input: 4, output: 20, cacheRead: 0.2 },
  { prefix: 'claude-sonnet-5-6', input: 2, output: 10, cacheRead: 0.1 },
  // Still answers when the API retries a declined request on it.
  { prefix: 'claude-sonnet-5-5', input: 2, output: 10, cacheRead: 0.1 },
  { prefix: 'claude-haiku-5-5', input: 0.1, output: 0.5, cacheRead: 0.01 },
] as const

const CACHE_WRITE_FACTOR = 1.25
const LONG_CACHE_WRITE_FACTOR = 2

export type Usage = {
  // Every input token: fresh, written to the cache and read from it.
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  // Every cache write. The ones kept for an hour are also counted in
  // `cacheWriteLongTokens`, since they cost more.
  cacheWriteTokens: number
  cacheWriteLongTokens?: number
}

export function noUsage(): Usage {
  return {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    cacheWriteLongTokens: 0,
  }
}

/** The usage block of one Claude API response, as the API reports it. */
type AnthropicUsage = {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens?: number | null
  cache_creation_input_tokens?: number | null
  cache_creation?: { ephemeral_1h_input_tokens?: number } | null
}

/**
 * A Claude response's tokens. Its `input_tokens` leaves out what was read
 * from the cache or written to it, and `Usage` counts those too.
 */
export function anthropicUsage(usage: AnthropicUsage): Usage {
  const write = usage.cache_creation_input_tokens ?? 0
  const read = usage.cache_read_input_tokens ?? 0
  return {
    inputTokens: usage.input_tokens + write + read,
    outputTokens: usage.output_tokens,
    cacheReadTokens: read,
    cacheWriteTokens: write,
    cacheWriteLongTokens: usage.cache_creation?.ephemeral_1h_input_tokens ?? 0,
  }
}

/** Adds one response's tokens to a running total. */
export function addUsage(total: Usage, usage: Usage): void {
  total.inputTokens += usage.inputTokens
  total.outputTokens += usage.outputTokens
  total.cacheReadTokens += usage.cacheReadTokens
  total.cacheWriteTokens += usage.cacheWriteTokens
  total.cacheWriteLongTokens =
    (total.cacheWriteLongTokens ?? 0) + (usage.cacheWriteLongTokens ?? 0)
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
  const long = usage.cacheWriteLongTokens ?? 0
  return (
    (fresh * price.input +
      (usage.cacheWriteTokens - long) * price.input * CACHE_WRITE_FACTOR +
      long * price.input * LONG_CACHE_WRITE_FACTOR +
      usage.cacheReadTokens * price.cacheRead +
      usage.outputTokens * price.output) /
    1_000_000
  )
}
