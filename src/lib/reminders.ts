import { mondayOf, shiftDay } from '@/convex/lib/day'
import type { Reminders } from '@/convex/lib/person'

// The tab a tap on a notification opens, chosen to match what it is about.
export type NotificationTarget = 'today' | 'coach' | 'progress' | 'profile'

export type Reminder = {
  at: Date
  title: string
  body: string
  open: NotificationTarget
}

export type ReminderInput = {
  now: Date
  // The device's day, `YYYY-MM-DD`.
  today: string
  reminders: Reminders
  loggedToday: boolean
  // Whether anything is logged since Monday.
  loggedThisWeek: boolean
  // Days from today onwards, each with the titles not yet ticked off.
  plans: { day: string; titles: string[] }[]
  // The day of the newest weigh-in, or null when there is none.
  lastWeighIn: string | null
}

// How many days ahead nudges are queued. The queue is rebuilt each time the
// app opens, so this only has to cover a spell away from it.
const DAYS = 7
const PLAN_TIME = '07:00'
const WEIGH_TIME = '07:30'
const WEIGH_EVERY_DAYS = 7
const RECAP_TIME = '08:00'

/** The moment `time` (`HH:MM`) on `day`, on the device's clock. */
export function at(day: string, time: string): Date {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
  const [hours = 0, minutes = 0] = time.split(':').map(Number)
  return new Date(year, month - 1, date, hours, minutes)
}

function listed(titles: string[]): string {
  const shown = titles.slice(0, 3).join(', ')
  return titles.length > 3 ? `${shown} and ${titles.length - 3} more` : shown
}

/**
 * Every local notification that should be waiting on the phone right now.
 * Nothing is queued for a moment that has passed, and today's food nudge is
 * left out once something is logged.
 */
export function planReminders(input: ReminderInput): Reminder[] {
  const { now, today, reminders } = input
  const queue: Reminder[] = []
  const add = (reminder: Reminder) => {
    if (reminder.at.getTime() > now.getTime()) {
      queue.push(reminder)
    }
  }

  for (let offset = 0; offset < DAYS; offset++) {
    const day = shiftDay(today, offset)

    if (reminders.log && !(offset === 0 && input.loggedToday)) {
      add({
        at: at(day, reminders.logTime),
        title: 'What did you eat today?',
        body: 'Tell the coach. A quick message or a photo is enough.',
        open: 'coach',
      })
    }

    const titles = input.plans.find((plan) => plan.day === day)?.titles ?? []
    if (reminders.plan && titles.length > 0) {
      add({
        at: at(day, PLAN_TIME),
        // Fires that morning, so it is always about today.
        title: 'On the plan today',
        body: listed(titles),
        open: 'today',
      })
    }
  }

  if (reminders.weighIn && input.lastWeighIn !== null) {
    const due = shiftDay(input.lastWeighIn, WEIGH_EVERY_DAYS)
    // Overdue already: ask tomorrow morning instead of never.
    const day = due > today ? due : shiftDay(today, 1)
    add({
      at: at(day, WEIGH_TIME),
      title: 'Time for a weigh-in',
      // No length of time: an overdue one fires tomorrow, however long ago
      // the last weigh-in was.
      body: 'Step on the scale before breakfast and tell the coach.',
      open: 'coach',
    })
  }

  // The recap is empty for a week with nothing logged, so there is nothing
  // to announce after one. The copy names no figures: it is queued days
  // ahead, before the week's last entries are in.
  if (reminders.log && input.loggedThisWeek) {
    add({
      at: at(shiftDay(mondayOf(today), 7), RECAP_TIME),
      title: 'Last week, added up',
      body: 'See the days you logged, trained and hit your targets.',
      open: 'progress',
    })
  }

  // Sorted in place: the phone's JavaScript engine has no `toSorted`, and
  // the array is this function's own.
  // oxlint-disable-next-line unicorn/no-array-sort
  return queue.sort((a, b) => a.at.getTime() - b.at.getTime())
}
