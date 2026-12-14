/**
 * Mixes a `#RRGGBB` colour towards another by `amount`, 0 to 1. Used to
 * shade a ring's second lap deeper as it goes further past the target.
 */
export function mixHex(from: string, to: string, amount: number): string {
  const t = Math.min(Math.max(amount, 0), 1)
  const channel = (hex: string, at: number) =>
    Number.parseInt(hex.slice(at, at + 2), 16)
  return `#${[1, 3, 5]
    .map((at) =>
      Math.round(channel(from, at) + (channel(to, at) - channel(from, at)) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}
