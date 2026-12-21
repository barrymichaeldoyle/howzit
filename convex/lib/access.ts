// What each plan gets. Every number a price or an allowance depends on is
// in this file.

export const TRIAL_DAYS = 14
export const FREE_COACH_REPLIES_PER_WEEK = 3
// Fair use on a trial and on Plus. A full-coach reply costs about twenty
// times a logged meal, and a subscription does not cover more than this a
// day. Logging and health questions are never held back by it.
export const FULL_REPLIES_PER_DAY = 40
// Plus is sized for a heavy day with a gym session reported set by set,
// which ran to 68 messages in 24 hours in real use.
export const MESSAGES_PER_DAY = { free: 20, trial: 100, plus: 100 } as const

const DAY_MS = 24 * 60 * 60 * 1000
export const WEEK_MS = 7 * DAY_MS

export type Plan = keyof typeof MESSAGES_PER_DAY

/** What a message handed to the full coach is about. */
export const TOPICS = ['health', 'training_plan', 'other'] as const
export type Topic = (typeof TOPICS)[number]

type Standing = {
  _creationTime: number
  onboardedAt?: number
  trialEndsAt?: number
  plusUntil?: number
}

/** The trial runs from the end of onboarding unless a date was set by hand. */
export function trialEnd(profile: Standing): number {
  return (
    profile.trialEndsAt ??
    (profile.onboardedAt ?? profile._creationTime) + TRIAL_DAYS * DAY_MS
  )
}

export function planOf(profile: Standing, now: number): Plan {
  if (profile.plusUntil !== undefined && profile.plusUntil > now) {
    return 'plus'
  }
  return now < trialEnd(profile) ? 'trial' : 'free'
}

/** Whole days until a moment, never less than one while it is ahead. */
export function daysUntil(moment: number, now: number): number {
  return Math.max(0, Math.ceil((moment - now) / DAY_MS))
}

/**
 * How many full-coach replies are left this week, and in how many days the
 * next one frees up. `counted` holds the times of the counted replies in
 * the last seven days.
 */
export function allowance(counted: number[], now: number) {
  const live = counted.filter((time) => time > now - WEEK_MS)
  const oldest = Math.min(...live)
  return {
    left: Math.max(0, FREE_COACH_REPLIES_PER_WEEK - live.length),
    nextInDays: live.length === 0 ? 0 : daysUntil(oldest + WEEK_MS, now),
  }
}

export type Gate = 'open' | 'counted' | 'plus-only' | 'used-up' | 'day-full'

/**
 * Whether the full coach may answer. Health is never held back, whatever
 * the plan: a person describing a symptom gets the careful answer.
 */
export function gate(
  plan: Plan,
  about: Topic | 'photo',
  left: number,
  // Full-coach replies in the last 24 hours.
  fullToday = 0,
): Gate {
  if (about === 'health') {
    return 'open'
  }
  if (plan !== 'free') {
    return fullToday >= FULL_REPLIES_PER_DAY ? 'day-full' : 'open'
  }
  if (about === 'training_plan') {
    return 'plus-only'
  }
  return left > 0 ? 'counted' : 'used-up'
}

/**
 * Whether a person can search the chat. Search is part of Plus and the
 * trial. Scrolling back is not: everyone can read every message they have,
 * so an old answer about their health is never held back. Kept apart from
 * `gate`, which decides who the full coach answers.
 */
export function canSearch(plan: Plan): boolean {
  return plan !== 'free'
}

const days = (count: number) => (count === 1 ? 'a day' : `${count} days`)

/** What the person reads when the full coach is held back. */
export function heldBack(
  held: 'plus-only' | 'used-up' | 'day-full',
  about: Topic | 'photo',
  nextInDays: number,
): string {
  if (held === 'plus-only') {
    return 'Training plans are part of Plus.\n\nI can still log your training, save your events and tick off what is already planned.'
  }
  if (held === 'day-full') {
    return `That makes ${FULL_REPLIES_PER_DAY} coach replies in a day, which is the most Plus covers. The coach is back within a day.\n\nLogging works as always.`
  }
  const used = `this week's ${FREE_COACH_REPLIES_PER_WEEK} free coach replies are used. The next one frees up in ${days(Math.max(1, nextInDays))}.`
  return about === 'photo'
    ? `Reading a photo takes a coach reply, and ${used}\n\nType what you ate and I will log it.`
    : `That one is for the full coach, and ${used}\n\nLogging works as always.`
}
