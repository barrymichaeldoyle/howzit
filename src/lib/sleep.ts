type Span = { start: number; end: number }

/**
 * Minutes asleep across spans that may overlap. A watch and a phone can
 * both record the same night, and adding their spans would count it twice.
 */
export function minutesCovered(spans: readonly Span[]): number {
  const sorted = spans
    .filter((span) => span.end > span.start)
    .toSorted((a, b) => a.start - b.start)
  let total = 0
  let reached = Number.NEGATIVE_INFINITY
  for (const span of sorted) {
    const from = Math.max(span.start, reached)
    if (span.end > from) {
      total += span.end - from
      reached = span.end
    }
  }
  return Math.round(total / 60_000)
}
