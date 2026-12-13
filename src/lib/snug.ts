/** One laid-out line of text, as wide as it was drawn. */
type Line = { width: number }

/**
 * The width to try so wrapped text sits in lines of about equal length,
 * or null when it is one line, too long to be worth it, or already even.
 * "Two eggs on toast and a flat / white" becomes "Two eggs on toast / and
 * a flat white".
 */
export function balancedWidth(lines: Line[]): number | null {
  if (lines.length < 2 || lines.length > 3) {
    return null
  }
  const widest = snugWidth(lines)
  const total = lines.reduce((sum, line) => sum + line.width, 0)
  // A little over the average, because words do not split evenly.
  const target = Math.ceil((total / lines.length) * 1.12)
  return target < widest - 8 ? target : null
}

/** The width of the widest line, rounded up so it does not rewrap. */
export function snugWidth(lines: Line[]): number {
  return Math.ceil(Math.max(0, ...lines.map((line) => line.width))) + 1
}
