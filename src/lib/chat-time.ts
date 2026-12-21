import { daysBetween, localDay, weekdayOf } from '@/convex/lib/day'
import { dayLabel } from '@/lib/format'

/**
 * The device's clock as the chat needs it. `zone` is not read here, but a
 * change of time zone gives a new clock, so labels worked out from it are
 * worked out again.
 */
export type Clock = { today: string; hour24: boolean; zone: string | null }

/**
 * A server older than the app sends no time with a message. The chat then
 * shows no time and no headings, rather than "NaN:NaN".
 */
function known(at: number | undefined): at is number {
  return at !== undefined && Number.isFinite(at)
}

/**
 * The time on a message bubble, on the device's clock: "14:32" or
 * "2:32 pm". `at` is milliseconds since the epoch, read in the device's
 * time zone. Null when the server sent no time.
 */
export function messageTime(at: number, hour24: boolean): string | null {
  if (!known(at)) {
    return null
  }
  const date = new Date(at)
  const hours = date.getHours()
  const minutes = String(date.getMinutes()).padStart(2, '0')
  if (hour24) {
    return `${String(hours).padStart(2, '0')}:${minutes}`
  }
  const half = hours % 12 === 0 ? 12 : hours % 12
  return `${half}:${minutes} ${hours < 12 ? 'am' : 'pm'}`
}

/**
 * What the line above a day's first message says: "Today", "Yesterday",
 * the weekday within the last week, then a date such as "Mon 14 Dec".
 * A date in another year carries the year.
 */
export function dayHeading(at: number, today: string): string {
  const day = localDay(new Date(at))
  const ago = daysBetween(day, today)
  if (ago === 0) {
    return 'Today'
  }
  if (ago === 1) {
    return 'Yesterday'
  }
  if (ago > 1 && ago < 7) {
    const weekday = weekdayOf(day)
    return weekday.charAt(0).toUpperCase() + weekday.slice(1)
  }
  const year = day.slice(0, 4)
  return year === today.slice(0, 4) ? dayLabel(day) : `${dayLabel(day)} ${year}`
}

/**
 * The heading to draw above a message, or null when the message before it
 * fell on the same day. The first message in the chat always gets one.
 * Null too when the server sent no time.
 */
export function headingAbove(
  at: number,
  before: number | undefined,
  today: string,
): string | null {
  if (!known(at)) {
    return null
  }
  if (known(before) && localDay(new Date(before)) === localDay(new Date(at))) {
    return null
  }
  return dayHeading(at, today)
}
