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
}: GreetingInput): string {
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
    return `${hello} Tell me when you eat or train and I will keep count.`
  }
  if (isEvening(hour)) {
    return `${hello} What would you like tomorrow to look like?`
  }
  return back
    ? `${hello} What is on the menu today?`
    : `${hello} What have you eaten so far today?`
}

type WelcomeInput = {
  name: string
  // The energy range, already written in the person's unit.
  energy: string
  protein: { min: number; max: number }
  // Whether onboarding finished late in the person's day.
  evening: boolean
  // Whether they are training for an event, which the coach asks about.
  event: boolean
}

/** The coach's first message, sent when onboarding is finished. */
export function welcomeText({
  name,
  energy,
  protein,
  evening,
  event,
}: WelcomeInput): string {
  const targets = `Howzit, ${name}. Your starting target is ${energy} and ${protein.min} to ${protein.max} g of protein a day.`
  const next = evening
    ? 'It is late in the day, so tomorrow is a good place to start. Tell me what you would like it to look like and I will help you plan it. If you want today counted too, tell me what you ate.'
    : 'Tell me what you eat as you go, by typing, talking or sending a photo, and I will keep count.'
  const ask = event ? ' Which event are you training for, and when is it?' : ''
  return `${targets} ${next} You can ask me to change the targets at any time.${ask}`
}
