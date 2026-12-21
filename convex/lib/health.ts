import { v, type Infer } from 'convex/values'

// The shape of a night. Times are "HH:MM" on the person's own clock,
// worked out where the data came from, since the server never turns a
// timestamp into local time. The night belongs to the day it ended on.
const nightFields = v.object({
  bedTime: v.string(),
  wakeTime: v.string(),
  // Awake between falling asleep and the last wake, which is getting up.
  awakeMinutes: v.number(),
  // Wake-ups of 5 minutes or more. Left out where the source cannot say.
  wakeCount: v.optional(v.number()),
})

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
  // The shape of that night, where the phone or watch gives it.
  night: v.optional(nightFields),
}

const figures = v.object(healthFigures)
export type HealthFigures = Infer<typeof figures>
export type Night = Infer<typeof nightFields>

type Measure = Exclude<keyof HealthFigures, 'night'>

const LIMITS: Record<Measure, number> = {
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
  for (const key of Object.keys(LIMITS) as Measure[]) {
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

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/
// More wake-ups than this in one night is a fault in the data.
const MAX_WAKES = 30

/**
 * A night worth keeping, or undefined. Unlike the figures above, zero is
 * a real answer here: a night with no wake-ups.
 */
export function cleanNight(raw: Night | undefined): Night | undefined {
  if (
    raw === undefined ||
    !CLOCK.test(raw.bedTime) ||
    !CLOCK.test(raw.wakeTime) ||
    !Number.isFinite(raw.awakeMinutes) ||
    raw.awakeMinutes < 0 ||
    raw.awakeMinutes > 24 * 60
  ) {
    return undefined
  }
  const wakes = raw.wakeCount
  return {
    bedTime: raw.bedTime,
    wakeTime: raw.wakeTime,
    awakeMinutes: Math.round(raw.awakeMinutes),
    ...(wakes !== undefined &&
    Number.isFinite(wakes) &&
    wakes >= 0 &&
    wakes <= MAX_WAKES
      ? { wakeCount: Math.round(wakes) }
      : {}),
  }
}

/** "6 h 40 min", or "20 min" under an hour. */
export function sleepText(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = Math.round(minutes % 60)
  if (hours === 0) {
    return `${rest} min`
  }
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

/** "awake 1 h 20 min across 4 wake-ups", or what the source allows. */
function awakeText({ awakeMinutes, wakeCount }: Night): string {
  const awake = `awake ${sleepText(awakeMinutes)}`
  if (wakeCount === undefined) {
    return awakeMinutes === 0 ? 'no time awake' : awake
  }
  if (wakeCount === 0) {
    return awakeMinutes === 0
      ? 'no wake-ups'
      : `${awake}, no wake-up of 5 min or more`
  }
  return `${awake} across ${wakeCount} wake-up${wakeCount === 1 ? '' : 's'}`
}

/** "slept 7 h 4 min, 23:10 to 06:40, awake 1 h 20 min across 4 wake-ups" */
function sleepPart({ sleepMinutes, night }: HealthFigures): string[] {
  const parts = [
    ...(sleepMinutes === undefined ? [] : [`slept ${sleepText(sleepMinutes)}`]),
    ...(night === undefined
      ? []
      : [`${night.bedTime} to ${night.wakeTime}`, awakeText(night)]),
  ]
  return parts.length === 0 ? [] : [parts.join(', ')]
}

/** The figures as a short list, in kJ. Empty when there are none. */
export function healthParts(day: HealthFigures): string[] {
  return [
    ...(day.activeKj === undefined ? [] : [`${day.activeKj} kJ active energy`]),
    ...(day.steps === undefined ? [] : [`${day.steps} steps`]),
    ...sleepPart(day),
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
