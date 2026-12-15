/** The span around a target that counts as on target. */
export type Range = { min: number; max: number }

/**
 * Which way a target points. Energy is a band to sit inside. Protein and
 * fibre are a floor to reach, and going past one is good, never "over".
 * Saturated fat is a ceiling to stay under.
 */
export type Goal = 'band' | 'floor' | 'ceiling'

/**
 * Where an amount leaves the day against its target. Amounts count from
 * the target itself, the figure the person can see, never from the edge
 * of the range. The range only decides what counts as on target.
 */
export type Standing =
  | { kind: 'on' }
  | { kind: 'met' }
  | { kind: 'left'; amount: number }
  | { kind: 'above'; amount: number }

export function standing(
  eaten: number,
  target: number,
  goal: Goal,
  range?: Range | undefined,
): Standing {
  // `|| 0` turns the -0 a rounding just under can give into 0.
  const gap = Math.round(target - eaten) || 0
  switch (goal) {
    case 'floor': {
      return gap <= 0 ? { kind: 'met' } : { kind: 'left', amount: gap }
    }
    case 'ceiling': {
      return gap >= 0
        ? { kind: 'left', amount: gap }
        : { kind: 'above', amount: -gap }
    }
    case 'band': {
      if (
        gap === 0 ||
        (range !== undefined && eaten >= range.min && eaten <= range.max)
      ) {
        return { kind: 'on' }
      }
      return gap > 0
        ? { kind: 'left', amount: gap }
        : { kind: 'above', amount: -gap }
    }
  }
}

/** True for a standing worth a tick: on target, or a floor reached. */
export function isGood(now: Standing): boolean {
  return now.kind === 'on' || now.kind === 'met'
}

/** A unit after a count, singular for one where English needs it. */
function counted(amount: number, unit: string): string {
  return amount === 1 && unit === 'glasses' ? 'glass' : unit
}

/** The words after the big figure, or the whole figure when there is none. */
export function standingWords(
  now: Standing,
  unit: string,
  goal: Goal,
): { value: string; words: string } {
  switch (now.kind) {
    case 'on': {
      return { value: 'On target', words: '' }
    }
    case 'met': {
      return { value: 'Target met', words: '' }
    }
    case 'left': {
      return {
        value: `${now.amount}`,
        words: `${counted(now.amount, unit)} ${goal === 'floor' ? 'to go' : 'left'}`,
      }
    }
    case 'above': {
      return {
        value: `${now.amount}`,
        words: `${counted(now.amount, unit)} above ${goal === 'ceiling' ? 'limit' : 'target'}`,
      }
    }
  }
}

/**
 * What eating the plan would do to the day, as the end of a sentence.
 * Undefined when there is nothing worth saying, such as a floor already
 * reached before the plan.
 */
export function planEffect(
  eaten: number,
  planned: number,
  target: number,
  goal: Goal,
  range?: Range | undefined,
): string | undefined {
  if (
    Math.round(planned) <= 0 ||
    (goal === 'floor' && standing(eaten, target, goal).kind === 'met')
  ) {
    return undefined
  }
  const after = standing(eaten + planned, target, goal, range)
  switch (after.kind) {
    case 'on': {
      return 'lands you on target'
    }
    case 'met': {
      return 'gets you to target'
    }
    case 'left': {
      return goal === 'floor'
        ? `leaves ${after.amount} to go`
        : `leaves ${after.amount}`
    }
    case 'above': {
      return `takes you ${after.amount} above ${goal === 'ceiling' ? 'the limit' : 'target'}`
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
