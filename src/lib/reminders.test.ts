import { describe, expect, it } from 'vitest'
import { at, planReminders, type ReminderInput } from './reminders'

const all = { log: true, logTime: '19:30', plan: true, weighIn: true }
const none = { log: false, logTime: '19:30', plan: false, weighIn: false }

const input = (over: Partial<ReminderInput> = {}): ReminderInput => ({
  now: at('2026-12-11', '12:00'),
  today: '2026-12-11',
  reminders: none,
  loggedToday: false,
  loggedThisWeek: false,
  plans: [],
  lastWeighIn: null,
  ...over,
})

const recap = (loggedThisWeek: boolean) =>
  planReminders(
    input({ reminders: { ...none, log: true }, loggedThisWeek }),
  ).filter((reminder) => reminder.open === 'progress')

describe('planReminders', () => {
  it('queues nothing when everything is off', () => {
    expect(planReminders(input({ lastWeighIn: '2026-12-01' }))).toEqual([])
  })

  it('queues a food nudge for each of the next seven evenings', () => {
    const queue = planReminders(input({ reminders: { ...none, log: true } }))
    expect(queue).toHaveLength(7)
    expect(queue[0]?.at).toEqual(at('2026-12-11', '19:30'))
    expect(queue[6]?.at).toEqual(at('2026-12-17', '19:30'))
    expect(queue[0]?.title).toBe('What did you eat today?')
  })

  it('skips tonight once something is logged, and after the time has passed', () => {
    const logged = planReminders(
      input({ reminders: { ...none, log: true }, loggedToday: true }),
    )
    expect(logged[0]?.at).toEqual(at('2026-12-12', '19:30'))
    const late = planReminders(
      input({
        reminders: { ...none, log: true },
        now: at('2026-12-11', '21:00'),
      }),
    )
    expect(late).toHaveLength(6)
  })

  it('never mentions a streak', () => {
    const queue = planReminders(input({ reminders: { ...none, log: true } }))
    expect(queue.every((item) => !/streak/i.test(item.title + item.body))).toBe(
      true,
    )
  })

  it('sends a morning note on days with something planned', () => {
    const queue = planReminders(
      input({
        reminders: { ...none, plan: true },
        plans: [
          { day: '2026-12-11', titles: ['Run'] },
          { day: '2026-12-12', titles: ['Gym', 'Lunch', 'Dinner', 'Snack'] },
          { day: '2026-12-13', titles: [] },
        ],
      }),
    )
    // Today's 07:00 has passed.
    expect(queue).toEqual([
      {
        at: at('2026-12-12', '07:00'),
        title: 'On the plan today',
        body: 'Gym, Lunch, Dinner and 1 more',
        open: 'today',
      },
    ])
  })

  it('asks for a weigh-in a week after the last, or tomorrow when overdue', () => {
    const weigh = { ...none, weighIn: true }
    expect(
      planReminders(input({ reminders: weigh, lastWeighIn: '2026-12-08' }))[0]
        ?.at,
    ).toEqual(at('2026-12-15', '07:30'))
    expect(
      planReminders(input({ reminders: weigh, lastWeighIn: '2026-11-20' }))[0]
        ?.at,
    ).toEqual(at('2026-12-12', '07:30'))
    expect(planReminders(input({ reminders: weigh }))).toEqual([])
  })

  it('returns everything in time order', () => {
    const queue = planReminders(
      input({
        reminders: all,
        plans: [{ day: '2026-12-12', titles: ['Run'] }],
        lastWeighIn: '2026-12-05',
      }),
    )
    const times = queue.map((reminder) => reminder.at.getTime())
    expect(times).toEqual(times.toSorted((a, b) => a - b))
    expect(queue).toHaveLength(9)
  })

  it('announces the recap on Monday morning after a week with a log', () => {
    expect(recap(false)).toEqual([])
    expect(recap(true).map((reminder) => reminder.at)).toEqual([
      at('2026-12-14', '08:00'),
    ])
  })

  it('opens the tab each reminder is about', () => {
    const queue = planReminders(
      input({
        reminders: all,
        loggedThisWeek: true,
        plans: [{ day: '2026-12-12', titles: ['Run'] }],
        lastWeighIn: '2026-12-05',
      }),
    )
    const opens = Object.fromEntries(
      queue.map((reminder) => [reminder.title, reminder.open]),
    )
    expect(opens).toEqual({
      'What did you eat today?': 'coach',
      'On the plan today': 'today',
      'Time for a weigh-in': 'coach',
      'Last week, added up': 'progress',
    })
  })
})
