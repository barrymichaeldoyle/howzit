import { undash } from './voice'

// When to send a push to someone who has stopped opening the app. Reminders
// scheduled on the phone run out a week after the app was last open, so
// this picks up from there, and only a handful of times.

const DAY_MS = 24 * 60 * 60 * 1000
const MINUTE_MS = 60 * 1000

// Days since the app was last open on which one nudge goes out. After the
// last of these the person is left alone.
export const NUDGE_DAYS = [7, 10, 14, 21, 30]
// Early evening on the person's own clock.
export const NUDGE_HOUR = 18

const TOKEN_PATTERN = /^Expo(nent)?PushToken\[[\w-]+\]$/

export function isPushToken(value: string): boolean {
  return value.length <= 200 && TOKEN_PATTERN.test(value)
}

/** Timezones run from UTC-12 to UTC+14. */
export function isUtcOffset(minutes: number): boolean {
  return Number.isInteger(minutes) && minutes >= -720 && minutes <= 840
}

function localDayNumber(at: number, utcOffsetMinutes: number): number {
  return Math.floor((at + utcOffsetMinutes * MINUTE_MS) / DAY_MS)
}

export function localHour(at: number, utcOffsetMinutes: number): number {
  const sinceMidnight =
    (((at + utcOffsetMinutes * MINUTE_MS) % DAY_MS) + DAY_MS) % DAY_MS
  return Math.floor(sinceMidnight / (60 * MINUTE_MS))
}

export type NudgeInput = {
  now: number
  // When the app was last open on this phone.
  seenAt: number
  utcOffsetMinutes: number
  nudgedAt?: number
}

/**
 * Whether this phone should get a nudge in the hour containing `now`. The
 * caller runs once an hour, so each local hour is seen once.
 */
export function nudgeDue(input: NudgeInput): boolean {
  const { now, seenAt, utcOffsetMinutes, nudgedAt } = input
  if (localHour(now, utcOffsetMinutes) !== NUDGE_HOUR) {
    return false
  }
  const today = localDayNumber(now, utcOffsetMinutes)
  if (
    nudgedAt !== undefined &&
    localDayNumber(nudgedAt, utcOffsetMinutes) === today
  ) {
    return false
  }
  return NUDGE_DAYS.includes(today - localDayNumber(seenAt, utcOffsetMinutes))
}

export function nudgeCopy(name: string | undefined, daysSinceSeen: number) {
  return {
    title: name === undefined ? 'Howzit?' : `Howzit, ${name}?`,
    body:
      daysSinceSeen <= 7
        ? 'It has been a week. Tell the coach what you ate today and carry on from here.'
        : 'It has been a while. One message to the coach is enough to start again.',
  }
}

export function daysAway(input: NudgeInput): number {
  return (
    localDayNumber(input.now, input.utcOffsetMinutes) -
    localDayNumber(input.seenAt, input.utcOffsetMinutes)
  )
}

// A phone shows about four lines before cutting a notification off, and
// Apple and Google refuse one over 4 KB.
const PREVIEW_LENGTH = 240

/**
 * A coach reply as a notification shows it: no bold or tip markers, no
 * blank lines, and cut at a word when it is long.
 */
export function replyPreview(text: string): string {
  const plain = undash(text)
    .replaceAll(/\*\*(?=\S)([^*\n]+?)\*\*/g, '$1')
    .replaceAll(/^>\s*/gm, '')
    .replaceAll(/\n\s*\n/g, '\n')
    .trim()
  if (plain.length <= PREVIEW_LENGTH) {
    return plain
  }
  const cut = plain.slice(0, PREVIEW_LENGTH)
  const end = cut.search(/\s\S*$/)
  return `${(end > 0 ? cut.slice(0, end) : cut).trimEnd()}…`
}
