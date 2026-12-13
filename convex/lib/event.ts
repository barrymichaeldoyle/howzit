import { daysBetween } from './day'

// Enough for someone who races most months.
export const MAX_EVENTS = 12
// Two years. People enter big events a long way ahead.
export const MAX_EVENT_DAYS_AHEAD = 730
// How long a finished event stays in front of the coach, so it can plan
// the easy days after it.
export const EVENT_RECOVERY_DAYS = 14

/** "today", "tomorrow", "in 9 days", "in 6 weeks", "in 5 months". */
export function countdown(today: string, day: string): string {
  const days = daysBetween(today, day)
  if (days <= 0) {
    return days === 0 ? 'today' : 'done'
  }
  if (days === 1) {
    return 'tomorrow'
  }
  if (days < 14) {
    return `in ${days} days`
  }
  if (days < 84) {
    return `in ${Math.round(days / 7)} weeks`
  }
  return `in ${Math.round(days / 30.44)} months`
}

/** How far off a day is, for the coach: exact days, and weeks once useful. */
export function distance(today: string, day: string): string {
  const days = daysBetween(today, day)
  if (days === 0) {
    return 'today'
  }
  const count = Math.abs(days)
  const plain = `${count} day${count === 1 ? '' : 's'}`
  if (days < 0) {
    return `${plain} ago`
  }
  const weeks = Math.floor(days / 7)
  return weeks >= 2 ? `in ${plain}, ${weeks} full weeks` : `in ${plain}`
}
