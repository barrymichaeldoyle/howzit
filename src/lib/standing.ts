/** The span around a target that counts as on target. */
export type Range = { min: number; max: number }

/**
 * Where an amount leaves the day against its target. "over" and "left"
 * count from the target itself, the figure the person can see, never from
 * the edge of the range. The range only decides what counts as on target.
 */
export type Standing =
  | { kind: 'on' }
  | { kind: 'left'; amount: number }
  | { kind: 'over'; amount: number }

export function standing(
  eaten: number,
  target: number,
  range?: Range | undefined,
): Standing {
  if (range !== undefined && eaten >= range.min && eaten <= range.max) {
    return { kind: 'on' }
  }
  const gap = Math.round(target - eaten)
  if (gap === 0) {
    return { kind: 'on' }
  }
  return gap > 0
    ? { kind: 'left', amount: gap }
    : { kind: 'over', amount: -gap }
}

/** What eating the plan would do to the day, as the end of a sentence. */
export function planEffect(
  eaten: number,
  planned: number,
  target: number,
  range?: Range | undefined,
): string {
  const after = standing(eaten + planned, target, range)
  switch (after.kind) {
    case 'on': {
      return 'lands you on target'
    }
    case 'left': {
      return `leaves ${after.amount}`
    }
    case 'over': {
      return `takes you ${after.amount} over`
    }
  }
}

/**
 * What to call the meals still planned. One meal goes by its slot when the
 * title has one, as in "Dinner: lasagne".
 */
export function planName(titles: string[]): string {
  if (titles.length > 1) {
    return 'Meals planned'
  }
  const slot = titles[0]?.split(':')[0]?.trim() ?? ''
  return titles[0]?.includes(':') === true && slot !== '' ? slot : 'Planned'
}
