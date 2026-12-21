import { describe, expect, it } from 'vitest'
import type { Id } from '../_generated/dataModel'
import { watchPlans, watchSession } from './watchGym'

const TODAY = '2026-12-21'
const NOW = Date.UTC(2026, 11, 21, 18, 0)
const HOUR = 3_600_000

function plan(
  id: string,
  extra: Partial<{
    day: string
    kind: 'workout' | 'meal'
    title: string
    details: string
    doneAt: number
    startedAt: number
  }> = {},
) {
  return {
    _id: id as Id<'plans'>,
    day: TODAY,
    kind: 'workout' as const,
    title: 'Legs',
    details: 'Squat: 3 x 5 at 100 kg, rest 2 min',
    ...extra,
  }
}

describe('watchPlans', () => {
  it('puts the session under way before one only planned', () => {
    const due = plan('due')
    const started = plan('started', { startedAt: NOW - HOUR })
    expect(
      watchPlans([due, started], TODAY, NOW).map((one) => one._id),
    ).toEqual(['started', 'due'])
  })

  it('leaves out one started hours ago, a done one and a meal', () => {
    const plans = [
      plan('stale', { startedAt: NOW - 7 * HOUR }),
      plan('done', { doneAt: NOW - HOUR }),
      plan('meal', { kind: 'meal' }),
      plan('yesterday', { day: '2026-12-20' }),
    ]
    expect(watchPlans(plans, TODAY, NOW)).toEqual([])
  })
})

describe('watchSession', () => {
  it('builds a planned session with its sets and rest', () => {
    const session = watchSession({
      plans: [plan('legs')],
      lifts: [],
      today: TODAY,
      now: NOW,
      unit: 'kg',
    })
    expect(session).toMatchObject({
      planId: 'legs',
      title: 'Legs',
      startedAt: null,
      unit: 'kg',
    })
    expect(session?.items).toEqual([
      {
        kind: 'sets',
        name: 'Squat',
        plan: '3 x 5 at 100 kg, rest 2 min',
        timed: false,
        restSeconds: 120,
        sets: [
          { weightKg: 100, reps: 5, done: false },
          { weightKg: 100, reps: 5, done: false },
          { weightKg: 100, reps: 5, done: false },
        ],
      },
    ])
  })

  it('shows sets already saved as done', () => {
    const session = watchSession({
      plans: [plan('legs', { startedAt: NOW - HOUR })],
      lifts: [
        {
          day: TODAY,
          exercise: 'Squat',
          weightKg: 100,
          reps: [5],
          at: NOW - HOUR / 2,
        },
      ],
      today: TODAY,
      now: NOW,
      unit: 'kg',
    })
    const squat = session?.items[0]
    expect(squat?.kind === 'sets' && squat.sets.map((set) => set.done)).toEqual(
      [true, false, false],
    )
  })

  it('skips a plan with no sets in it', () => {
    const session = watchSession({
      plans: [plan('run', { title: 'Easy run', details: 'Run: 30 min' })],
      lifts: [],
      today: TODAY,
      now: NOW,
      unit: 'kg',
    })
    expect(session).toBeNull()
  })

  it('falls back to sets logged today after the last finished session', () => {
    const session = watchSession({
      plans: [plan('legs', { doneAt: NOW - 3 * HOUR })],
      lifts: [
        {
          day: TODAY,
          exercise: 'Curl',
          weightKg: 12,
          reps: [10, 10],
          at: NOW - HOUR,
        },
        {
          day: TODAY,
          exercise: 'Squat',
          weightKg: 100,
          reps: [5, 5, 5],
          at: NOW - 4 * HOUR,
        },
      ],
      today: TODAY,
      now: NOW,
      unit: 'lb',
    })
    expect(session).toMatchObject({
      planId: null,
      title: 'Gym session',
      startedAt: NOW - HOUR,
      unit: 'lb',
    })
    expect(session?.items.map((item) => item.name)).toEqual(['Curl'])
  })

  it('has nothing to show on a day with no plan and no sets', () => {
    expect(
      watchSession({
        plans: [],
        lifts: [],
        today: TODAY,
        now: NOW,
        unit: 'kg',
      }),
    ).toBeNull()
  })
})
