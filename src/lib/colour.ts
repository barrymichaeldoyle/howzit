function channel(hex: string, at: number): number {
  return Number.parseInt(hex.slice(at, at + 2), 16)
}

/**
 * Mixes a `#RRGGBB` colour towards another by `amount`, 0 to 1. Used to
 * shade a ring's second lap deeper as it goes further past the target.
 */
export function mixHex(from: string, to: string, amount: number): string {
  const t = Math.min(Math.max(amount, 0), 1)
  return `#${[1, 3, 5]
    .map((at) =>
      Math.round(channel(from, at) + (channel(to, at) - channel(from, at)) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

/**
 * Picks a colour along evenly spaced stops for `value`, 0 to 1, blending
 * between the two stops it falls between. Used for the body map's heat.
 */
export function rampHex(stops: readonly string[], value: number): string {
  const first = stops[0]
  if (first === undefined) {
    throw new Error('rampHex needs at least one stop')
  }
  const at = Math.min(Math.max(value, 0), 1) * (stops.length - 1)
  const index = Math.min(Math.floor(at), stops.length - 2)
  const from = stops[index] ?? first
  const to = stops[index + 1] ?? from
  return mixHex(from, to, at - index)
}
