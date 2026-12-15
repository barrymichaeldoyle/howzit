// General guides for adults, matching the coach's prompt in
// `convex/lib/coach.ts`.
export const SAT_FAT_LIMIT_G = 20
export const FIBRE_AIM_G = { min: 25, max: 30 }

export type Meter = {
  // Rounded grams, as shown.
  grams: number
  // How far along the bar is filled, 0 to 1.
  fill: number
  // Says which way the figure should go, so the number can be read.
  note: string
}

/** Saturated fat is a ceiling: the bar fills towards the limit. */
export function satFatMeter(grams: number): Meter {
  const shown = Math.round(grams)
  return {
    grams: shown,
    fill: Math.min(Math.max(grams / SAT_FAT_LIMIT_G, 0), 1),
    note:
      shown > SAT_FAT_LIMIT_G
        ? `${shown - SAT_FAT_LIMIT_G} g over the ${SAT_FAT_LIMIT_G} g limit`
        : `Keep under ${SAT_FAT_LIMIT_G} g`,
  }
}

/** Fibre is something to reach: the bar fills towards the aim. */
export function fibreMeter(grams: number): Meter {
  const shown = Math.round(grams)
  return {
    grams: shown,
    fill: Math.min(Math.max(grams / FIBRE_AIM_G.min, 0), 1),
    note:
      shown >= FIBRE_AIM_G.min
        ? 'Aim reached'
        : `Aim for ${FIBRE_AIM_G.min} to ${FIBRE_AIM_G.max} g`,
  }
}
