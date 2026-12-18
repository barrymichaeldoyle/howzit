import { v, type Infer } from 'convex/values'

// A day of figures read from Apple Health on the person's phone. Every
// figure is optional: a phone with no watch has steps and little else.
export const healthFigures = {
  // Active energy, which leaves out what the body burns at rest.
  activeKj: v.optional(v.number()),
  steps: v.optional(v.number()),
  // Time asleep in the night that ended on this day.
  sleepMinutes: v.optional(v.number()),
  restingHr: v.optional(v.number()),
  hrvMs: v.optional(v.number()),
}

const figures = v.object(healthFigures)
export type HealthFigures = Infer<typeof figures>

const LIMITS: Record<keyof HealthFigures, number> = {
  activeKj: 60_000,
  steps: 200_000,
  sleepMinutes: 24 * 60,
  restingHr: 250,
  hrvMs: 500,
}

/**
 * The figures worth keeping: finite, above zero and within what a body can
 * do. Anything else is dropped, since it came from a phone and not from us.
 */
export function cleanHealth(raw: HealthFigures): HealthFigures {
  const clean: HealthFigures = {}
  for (const key of Object.keys(LIMITS) as (keyof HealthFigures)[]) {
    const value = raw[key]
    if (
      value !== undefined &&
      Number.isFinite(value) &&
      value > 0 &&
      value <= LIMITS[key]
    ) {
      clean[key] = Math.round(value)
    }
  }
  return clean
}

/** "6 h 40 min" */
export function sleepText(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = Math.round(minutes % 60)
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

/** The figures as a short list, in kJ. Empty when there are none. */
export function healthParts(day: HealthFigures): string[] {
  return [
    ...(day.activeKj === undefined ? [] : [`${day.activeKj} kJ active energy`]),
    ...(day.steps === undefined ? [] : [`${day.steps} steps`]),
    ...(day.sleepMinutes === undefined
      ? []
      : [`slept ${sleepText(day.sleepMinutes)}`]),
    ...(day.restingHr === undefined
      ? []
      : [`resting heart rate ${day.restingHr}`]),
    ...(day.hrvMs === undefined ? [] : [`HRV ${day.hrvMs} ms`]),
  ]
}

/** The nights a usual figure needs before it means anything. */
export const USUAL_MIN_NIGHTS = 4

export type UsualHealth = {
  nights: number
  sleepMinutes?: number
  restingHr?: number
  hrvMs?: number
}

/**
 * The person's usual sleep, resting heart rate and HRV: the average of
 * each over the nights that have it. A figure seen on fewer than
 * `USUAL_MIN_NIGHTS` nights is left out, and null when none qualifies,
 * so the coach never calls two nights "usual".
 */
export function usualHealth(
  days: readonly HealthFigures[],
): UsualHealth | null {
  const usual: UsualHealth = { nights: 0 }
  for (const key of ['sleepMinutes', 'restingHr', 'hrvMs'] as const) {
    const values = days
      .map((day) => day[key])
      .filter((value): value is number => value !== undefined)
    if (values.length >= USUAL_MIN_NIGHTS) {
      usual[key] = Math.round(
        values.reduce((sum, value) => sum + value, 0) / values.length,
      )
      usual.nights = Math.max(usual.nights, values.length)
    }
  }
  return usual.nights === 0 ? null : usual
}

type Recovery = {
  restingHr: number | null
  hrvMs: number | null
  usual: { restingHr?: number; hrvMs?: number } | null
}

/** ", usually 52", ", as usual", or nothing before there is a usual. */
function against(value: number, typical: number | undefined, unit = '') {
  if (typical === undefined) {
    return ''
  }
  return typical === value ? ', as usual' : `, usually ${typical}${unit}`
}

/**
 * Resting heart rate and HRV against the person's usual, for under the
 * day's tiles: "Resting heart rate 50, usually 52. HRV 64 ms, usually 58."
 * Readings with no verdict on them, since they are not a diagnosis. Null
 * when there are neither.
 */
export function recoveryText({
  restingHr,
  hrvMs,
  usual,
}: Recovery): string | null {
  const parts = [
    ...(restingHr === null
      ? []
      : [
          `Resting heart rate ${restingHr}${against(restingHr, usual?.restingHr)}.`,
        ]),
    ...(hrvMs === null
      ? []
      : [`HRV ${hrvMs} ms${against(hrvMs, usual?.hrvMs, ' ms')}.`]),
  ]
  return parts.length === 0 ? null : parts.join(' ')
}
