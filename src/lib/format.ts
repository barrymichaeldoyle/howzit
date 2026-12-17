const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

function parts(day: string) {
  // Noon UTC keeps the weekday right whatever the device's timezone.
  const date = new Date(`${day}T12:00:00Z`)
  return {
    weekday: WEEKDAYS[date.getUTCDay()] ?? '',
    month: MONTHS[date.getUTCMonth()] ?? '',
    date: date.getUTCDate(),
  }
}

/** "Sat 12 Dec" for a `YYYY-MM-DD` day. */
export function dayLabel(day: string): string {
  const { weekday, month, date } = parts(day)
  return `${weekday} ${date} ${month}`
}

const LONG_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const
const LONG_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

/** "Saturday 12 December" for a `YYYY-MM-DD` day. */
export function longDay(day: string): string {
  const date = new Date(`${day}T12:00:00Z`)
  return `${LONG_WEEKDAYS[date.getUTCDay()] ?? ''} ${date.getUTCDate()} ${LONG_MONTHS[date.getUTCMonth()] ?? ''}`
}

/** "S" for Saturday, for chart axes. */
/** An `HH:MM` time the way the phone shows times, 24-hour or not. */
export function clockLabel(time: string): string {
  const [hours = 0, minutes = 0] = time.split(':').map(Number)
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function weekdayInitial(day: string): string {
  return parts(day).weekday.slice(0, 1)
}

/** One decimal, without a trailing ".0". */
export function oneDecimal(value: number): string {
  return String(Math.round(value * 10) / 10)
}

/** Keeps a number on the same line as its unit: "14 kg", "600 kJ". */
export function keepUnits(text: string): string {
  return text.replace(
    /(\d) (?=(?:kJ|kcal|g|kg|km|m|cm|ml|l|min|h|reps|steps)\b)/g,
    '$1\u00A0',
  )
}

// About the most characters of body text that fit one line on a phone.
// A longer sentence wraps, and a line per sentence then leaves a word or
// two hanging on a line of its own.
const ONE_LINE = 47

/**
 * A line per sentence, so short copy breaks where the thought does and
 * not wherever the screen runs out. When any sentence is too long for one
 * line, the text flows as a paragraph instead.
 */
export function sentenceLines(text: string): string {
  const tidy = keepUnits(text)
  const sentences = tidy.split(/(?<=[.!?]["”]?)\s+(?=["“]?[A-Z])/)
  return sentences.every((sentence) => sentence.length <= ONE_LINE)
    ? sentences.join('\n')
    : tidy
}

/**
 * How a string is shown anywhere in the app. Two short sentences take a
 * line each. Longer text flows as a paragraph, since a line per sentence
 * would turn it into a list.
 */
export function tidyCopy(text: string): string {
  const lines = sentenceLines(text)
  return text.length <= 110 && lines.split('\n').length === 2
    ? lines
    : keepUnits(text)
}
