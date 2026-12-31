import { sleepText } from './health'
import type { SleepKind } from './person'

// What the coach says before the person has said anything, and how the app
// leans late in the day.

/**
 * The local hour from which the app looks towards tomorrow for someone who
 * has logged nothing today. A blank day at 8pm is better met with a plan
 * for tomorrow than with a list of things not done.
 */
export const EVENING_HOUR = 18

/** Days since anything was logged before the greeting welcomes someone back. */
export const AWAY_DAYS = 3

// Before this hour the person is still up from the day before. "Morning"
// would be wrong, and so would asking what they have eaten today.
export const LATE_HOUR = 4

// A night under this many minutes asleep is worth a word in the morning.
export const SHORT_NIGHT_MINUTES = 6 * 60

export function isEvening(hour: number): boolean {
  return hour >= EVENING_HOUR
}

type GreetingInput = {
  name: string | undefined
  // The hour on the person's own clock, 0 to 23.
  hour: number
  // Whether anything is logged today.
  logged: boolean
  // Days since the last day with anything logged. Null when there is none.
  daysAway: number | null
  // Last night's sleep from Apple Health, when it is connected and has it.
  sleepMinutes?: number | null | undefined
  // How they say they usually sleep.
  sleep?: SleepKind | undefined
}

/** What the coach says about a short night, or '' when there is none. */
function sleepNote(
  minutes: number | null | undefined,
  usual: SleepKind | undefined,
): string {
  if (
    minutes === null ||
    minutes === undefined ||
    minutes >= SHORT_NIGHT_MINUTES
  ) {
    return ''
  }
  // Someone whose nights are always like this needs no telling that it
  // was short, and no advice to sleep more.
  return usual === 'broken' || usual === 'varies'
    ? ` ${sleepText(minutes)} of sleep last night. Regular meals will carry today better than willpower.`
    : ` A short night, ${sleepText(minutes)}. Keep training easy today and eat regular meals.`
}

/**
 * The coach's opening line on the home screen. It never mentions a gap: a
 * person coming back after a week is welcomed and asked what is next.
 */
export function greeting({
  name,
  hour,
  logged,
  daysAway,
  sleepMinutes,
  sleep,
}: GreetingInput): string {
  if (hour < LATE_HOUR) {
    const still = name === undefined ? 'Still up?' : `Still up, ${name}?`
    return `${still} Tell me when you eat or train and I will keep count.`
  }
  const rest = hour < 12 ? sleepNote(sleepMinutes, sleep) : ''
  const part = hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening'
  const back = !logged && daysAway !== null && daysAway >= AWAY_DAYS
  const hello = back
    ? name === undefined
      ? 'Good to see you.'
      : `Good to see you, ${name}.`
    : name === undefined
      ? `${part}.`
      : `${part}, ${name}.`
  if (logged) {
    return `${hello}${rest} Tell me when you eat or train and I will keep count.`
  }
  if (isEvening(hour)) {
    return `${hello} What would you like tomorrow to look like?`
  }
  return back
    ? `${hello}${rest} What is on the menu today?`
    : `${hello}${rest} What have you eaten so far today?`
}

type WelcomeInput = {
  name: string | undefined
  // The energy range, already written in the person's unit.
  energy: string
  protein: { min: number; max: number }
  // Whether onboarding finished late in the person's day.
  evening: boolean
  // Whether they are training for an event, which the coach asks about.
  event: boolean
  // Whether they told onboarding what they usually eat.
  usual?: boolean
}

/** The coach's first message, sent when onboarding is finished. */
export function welcomeText({
  name,
  energy,
  protein,
  evening,
  event,
  usual = false,
}: WelcomeInput): string {
  const ask = event ? ' Which event are you training for, and when is it?' : ''
  const example = usual
    ? '“my usual breakfast, then a chicken wrap”'
    : '“oats and a coffee, then a chicken wrap”'
  const hello = name === undefined ? 'Howzit.' : `Howzit, ${name}.`
  const targets = `Your starting target is ${energy} and ${protein.min} to ${protein.max} g of protein a day.`
  if (evening) {
    return `${hello} ${targets} It is late in the day, so tomorrow is a good place to start. Tell me what you would like it to look like and I will help you plan it. If you want today counted too, tell me what you ate${usual ? ', and “my usual” is enough for the meals you told me about' : ''}. You can ask me to change the targets at any time.${ask}`
  }
  // The question comes first, since Today shows only the start of this
  // and the rings already show the targets.
  return `${hello} What have you eaten so far today? Tell me in one go, like ${example}, and I will add it all. ${targets} You can ask me to change it at any time. From then on, tell me as you go, by typing, talking or sending a photo.${ask}`
}
