const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/**
 * The calendar day in the user's own timezone, as `YYYY-MM-DD`. The device
 * computes it, because the server does not know where the user is and a meal
 * logged at 23:30 belongs to that evening, not to the next UTC day.
 */
export function localDay(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function isDay(value: string): boolean {
  if (!DAY_PATTERN.test(value)) {
    return false
  }
  const parsed = new Date(`${value}T00:00:00Z`)
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  )
}

/** The device's clock time as `HH:MM`, 24-hour. */
export function localTime(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes}`
}

/** The day `offset` days from `day`. Negative offsets go back in time. */
export function shiftDay(day: string, offset: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

/** Whole days from `from` to `to`. Negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const start = new Date(`${from}T00:00:00Z`).getTime()
  const end = new Date(`${to}T00:00:00Z`).getTime()
  return Math.round((end - start) / 86_400_000)
}

/** The `count` days ending on `last`, oldest first. */
export function daysEnding(last: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) =>
    shiftDay(last, index - count + 1),
  )
}

/**
 * Whether `day` could be today somewhere on Earth at the instant `now`.
 * Timezones run from UTC-12 to UTC+14, so a device's honest calendar day is
 * never more than one day from the UTC day. Anything else is a wrong clock
 * or a client making days up.
 */
export function isCurrentDay(day: string, now: number): boolean {
  const utcDay = new Date(now).toISOString().slice(0, 10)
  return day >= shiftDay(utcDay, -1) && day <= shiftDay(utcDay, 1)
}

export const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const
export type Weekday = (typeof WEEKDAYS)[number]

/** The weekday a `YYYY-MM-DD` day falls on. The same in every timezone. */
export function weekdayOf(day: string): Weekday {
  const index = new Date(`${day}T00:00:00Z`).getUTCDay()
  const name = WEEKDAYS[index]
  if (name === undefined) {
    throw new Error(`Not a day: ${day}`)
  }
  return name
}

/** The Monday of the week `day` is in. Weeks run Monday to Sunday. */
export function mondayOf(day: string): string {
  const sinceMonday = (WEEKDAYS.indexOf(weekdayOf(day)) + 6) % 7
  return shiftDay(day, -sinceMonday)
}
