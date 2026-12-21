import { describe, expect, it } from 'vitest'
import { exerciseFor } from './exercises'
import {
  addedItem,
  clock,
  followServer,
  gymPlanNote,
  liftSignature,
  newBest,
  nextUp,
  prescription,
  progress,
  restFor,
  savedLift,
  sessionMinutes,
  startFor,
  tickedAt,
  startingItem,
  typedNumber,
  withoutLastSet,
  withoutSet,
  withReps,
  withSet,
  withWeight,
  todaySignatures,
  workoutItems,
  type GymItem,
  type SetsItem,
} from './gym'

const line = (name: string, rest: string) => ({
  name,
  rest,
  exercise: exerciseFor(name),
})

const sets = (
  name: string,
  rest: string,
  ...more: Parameters<typeof startingItem>[1][]
) => {
  const item = startingItem(line(name, rest), more[0])
  if (item.kind !== 'sets') {
    throw new Error('Expected sets')
  }
  return item
}

describe('prescription', () => {
  it('reads sets, reps, weight and rest', () => {
    expect(prescription('4 x 8 at 60 kg, rest 90 s')).toEqual({
      sets: 4,
      reps: 8,
      timed: false,
      weightKg: 60,
      restSeconds: 90,
      minutes: null,
    })
  })

  it('takes the low end of a rep range and minutes of rest', () => {
    expect(prescription('3 sets of 8-12, rest 2 min')).toMatchObject({
      sets: 3,
      reps: 8,
      restSeconds: 120,
      minutes: null,
    })
  })

  it('turns pounds into kilograms', () => {
    expect(prescription('3 × 10 at 45 lb').weightKg).toBe(20.4)
  })

  it('reads held sets in seconds', () => {
    expect(prescription('3 x 45 seconds')).toMatchObject({
      sets: 3,
      reps: 45,
      timed: true,
    })
    expect(prescription('hold 60 s')).toMatchObject({
      sets: 1,
      reps: 60,
      timed: true,
    })
  })

  it('reads minutes for something done in one go', () => {
    expect(prescription('5 min easy warm-up')).toMatchObject({
      sets: null,
      minutes: 5,
    })
  })

  it('leaves out what the line does not say', () => {
    expect(prescription('easy pace')).toEqual({
      sets: null,
      reps: null,
      timed: false,
      weightKg: null,
      restSeconds: null,
      minutes: null,
    })
  })
})

describe('startingItem at a gym', () => {
  const gym = { dumbbellsKg: [5, 7.5, 10] }

  it('starts a planned weight the gym lacks at the nearest it has', () => {
    const item = startingItem(
      line('Concentration curl', '3 x 12 at 6 kg'),
      undefined,
      undefined,
      gym,
    )
    expect(item).toMatchObject({ kind: 'sets', plannedKg: 6 })
    expect(
      item.kind === 'sets' && item.sets.map((set) => set.weightKg),
    ).toEqual([5, 5, 5])
  })

  it('leaves a weight the gym has, or a gym that says nothing, alone', () => {
    const there = startingItem(
      line('Concentration curl', '3 x 12 at 7.5 kg'),
      undefined,
      undefined,
      gym,
    )
    expect(there).not.toHaveProperty('plannedKg')
    const unknown = startingItem(
      line('Leg press', '3 x 12 at 62 kg'),
      undefined,
      undefined,
      gym,
    )
    expect(unknown).not.toHaveProperty('plannedKg')
    expect(unknown.kind === 'sets' && unknown.sets[0]?.weightKg).toBe(62)
  })

  it('snaps the plan in a whole workout', () => {
    const [item] = workoutItems({
      details: '1. Concentration curl: 3 x 12 at 6 kg',
      cardioDone: [],
      lifts: [],
      today: '2026-12-12',
      gym,
    })
    expect(item).toMatchObject({ plannedKg: 6 })
  })
})

describe('gymPlanNote', () => {
  const home = { name: 'Home', unit: 'kg' as const, dumbbellsKg: [5, 7.5] }

  it('names each planned weight the gym lacks', () => {
    expect(
      gymPlanNote(
        '1. Concentration curl: 3 x 12 at 6 kg\n2. Lateral raise: 3 x 12 at 5 kg',
        home,
        'Fix it.',
      ),
    ).toBe(
      ' Home does not have every weight in it. Concentration curl 6 kg: this gym has 5 or 7.5 kg. Fix it.',
    )
  })

  it('is empty when everything fits or no gym is chosen', () => {
    expect(gymPlanNote('1. Lateral raise: 3 x 12 at 5 kg', home, 'x')).toBe('')
    expect(gymPlanNote('1. Curl: 3 x 12 at 6 kg', null, 'x')).toBe('')
  })
})

describe('startingItem', () => {
  it('starts from the plan', () => {
    const item = sets('Leg press', '4 x 8 at 60 kg', {
      exercise: 'Leg press',
      weightKg: 50,
      reps: [10, 10, 9],
    })
    expect(item.sets).toEqual(
      Array.from({ length: 4 }, (_, id) => ({
        id,
        weightKg: 60,
        reps: 8,
        done: false,
      })),
    )
  })

  it('falls back to the last session, set by set', () => {
    expect(
      sets('Bench press', '', {
        exercise: 'Bench press',
        weightKg: 14,
        reps: [10, 10, 8],
        setWeightsKg: [14, 14, 12],
      }).sets.map((set) => [set.weightKg, set.reps]),
    ).toEqual([
      [14, 10],
      [14, 10],
      [12, 8],
    ])
  })

  it('makes the rower minutes, not sets', () => {
    expect(
      startingItem(line('Rowing machine', '5 min easy warm-up'), undefined),
    ).toEqual({
      kind: 'cardio',
      name: 'Rowing machine',
      plan: '5 min easy warm-up',
      minutes: 5,
      done: false,
    })
  })

  it('makes a plank held sets', () => {
    expect(sets('Plank', '3 x 45 seconds')).toMatchObject({
      timed: true,
      sets: [{ reps: 45 }, { reps: 45 }, { reps: 45 }],
    })
    expect(sets('Plank', '').sets[0]?.reps).toBe(30)
  })

  it('brings back the sets already saved today, ticked', () => {
    const item = startingItem(
      line('Lat pulldown', '3 x 10 at 45 kg'),
      undefined,
      {
        exercise: 'Lat pulldown',
        weightKg: 45,
        reps: [10, 8],
        setWeightsKg: [45, 40],
      },
    )
    expect(item).toMatchObject({
      kind: 'sets',
      sets: [
        { id: 0, weightKg: 45, reps: 10, done: true },
        { id: 1, weightKg: 40, reps: 8, done: true },
        { id: 2, weightKg: 40, reps: 10, done: false },
      ],
    })
  })
})

describe('changing sets', () => {
  const curl: SetsItem = {
    kind: 'sets',
    name: 'Concentration curl',
    plan: '',
    timed: false,
    sets: [
      { id: 0, weightKg: 12, reps: 12, done: true },
      { id: 1, weightKg: 12, reps: 12, done: false },
      { id: 2, weightKg: 12, reps: 12, done: false },
    ],
  }

  it('carries a new weight to the later sets not done', () => {
    expect(withWeight(curl, 1, 10).sets.map((set) => set.weightKg)).toEqual([
      12, 10, 10,
    ])
  })

  it('leaves a done set alone when a later one changes', () => {
    const changed = withWeight(withWeight(curl, 2, 14), 1, 10)
    expect(changed.sets.map((set) => set.weightKg)).toEqual([12, 10, 14])
  })

  it('carries a new rep target to the later sets that shared it', () => {
    expect(withReps(curl, 1, 8).sets.map((set) => set.reps)).toEqual([12, 8, 8])
    const split = withReps(withReps(curl, 2, 10), 1, 8)
    expect(split.sets.map((set) => set.reps)).toEqual([12, 8, 10])
  })

  it('corrects a done set alone', () => {
    expect(withReps(curl, 0, 9).sets.map((set) => set.reps)).toEqual([
      9, 12, 12,
    ])
  })

  it('takes out any one set, but never the only one', () => {
    expect(withoutSet(curl, 0).sets.map((set) => set.id)).toEqual([1, 2])
    const single: SetsItem = { ...curl, sets: curl.sets.slice(0, 1) }
    expect(withoutSet(single, 0)).toBe(single)
  })

  it('adds a set like the last, and takes off one not done', () => {
    const more = withSet(withWeight(curl, 2, 10))
    expect(more.sets.at(-1)).toEqual({
      id: 3,
      weightKg: 10,
      reps: 12,
      done: false,
    })
    expect(withoutLastSet(more).sets).toHaveLength(3)
    const single: SetsItem = { ...curl, sets: curl.sets.slice(0, 1) }
    expect(withoutLastSet(single)).toBe(single)
  })

  it('saves only the done sets, with weights when they differ', () => {
    expect(savedLift(curl)).toEqual({
      exercise: 'Concentration curl',
      weightKg: 12,
      reps: [12],
    })
    const dropped = {
      ...curl,
      sets: curl.sets.map((set, index) => ({
        ...set,
        done: true,
        weightKg: index === 2 ? 10 : 12,
      })),
    }
    expect(savedLift(dropped)).toEqual({
      exercise: 'Concentration curl',
      weightKg: 12,
      reps: [12, 12, 12],
      setWeightsKg: [12, 12, 10],
    })
    expect(
      savedLift({
        ...curl,
        sets: curl.sets.map((set) => ({ ...set, done: false })),
      }),
    ).toBeNull()
  })
})

describe('restFor', () => {
  it('uses the planned rest, or a default for the kind', () => {
    expect(restFor({ plan: '3 x 10, rest 60 s', timed: false })).toBe(60)
    expect(restFor({ plan: '3 x 10', timed: false })).toBe(90)
    expect(restFor({ plan: '', timed: true })).toBe(45)
  })

  it('rests longer after a big lift and shorter after a small one', () => {
    expect(restFor({ name: 'Leg press', plan: '3 x 10', timed: false })).toBe(
      150,
    )
    expect(
      restFor({ name: 'Concentration curl', plan: '3 x 12', timed: false }),
    ).toBe(60)
    expect(restFor({ name: 'Lunges', plan: '', timed: false })).toBe(90)
    expect(
      restFor({ name: 'Leg press', plan: '3 x 10, rest 2 min', timed: false }),
    ).toBe(120)
  })
})

describe('progress', () => {
  it('counts sets and cardio', () => {
    expect(
      progress([
        { kind: 'cardio', name: 'Rower', plan: '', minutes: 5, done: true },
        sets('Squat', '3 x 5'),
      ]),
    ).toEqual({ done: 1, total: 4 })
  })
})

describe('typedNumber', () => {
  it('reads a comma as a decimal point and turns down the rest', () => {
    expect(typedNumber('12,5')).toBe(12.5)
    expect(typedNumber(' 12 ')).toBe(12)
    expect(typedNumber('')).toBeNull()
    expect(typedNumber('abc')).toBeNull()
    expect(typedNumber('-2')).toBeNull()
  })
})

describe('clock', () => {
  it('shows minutes and seconds, rounding up, never below zero', () => {
    expect(clock(65)).toBe('1:05')
    expect(clock(0.2)).toBe('0:01')
    expect(clock(-3)).toBe('0:00')
  })
})

describe('workoutItems', () => {
  const details = [
    '0. Rowing machine: 5 min easy warm-up',
    '1. Leg press: 3 x 12 at 100 kg',
    '3. Vertical traction: 3 x 10 at 45 kg',
    '6. Concentration curl: 3 x 12 at 6 kg',
    '7. Plank: 3 x 45 seconds',
    'Start lighter on the leg press if the first set is hard.',
  ].join('\n')

  it('turns a plan into cardio, sets and holds', () => {
    const items = workoutItems({
      details,
      cardioDone: [],
      lifts: [],
      today: '2026-12-18',
    })
    expect(items.map((item) => [item.name, item.kind])).toEqual([
      ['Rowing machine', 'cardio'],
      ['Leg press', 'sets'],
      ['Vertical traction', 'sets'],
      ['Concentration curl', 'sets'],
      ['Plank', 'sets'],
    ])
    expect(items[4]).toMatchObject({ timed: true })
  })

  it('leaves out lifts from an earlier session the same day', () => {
    const start = Date.UTC(2026, 11, 18, 17)
    const items = workoutItems({
      details: 'Rowing machine, 10 min',
      cardioDone: [],
      lifts: [
        {
          day: '2026-12-18',
          exercise: 'Leg press',
          weightKg: 100,
          reps: [12],
          at: start - 3_600_000,
        },
        {
          day: '2026-12-18',
          exercise: 'Face pulls',
          weightKg: 20,
          reps: [15],
          at: start + 60_000,
        },
      ],
      today: '2026-12-18',
      since: start,
    })
    expect(items.map((item) => item.name)).toEqual([
      'Rowing machine',
      'Face pulls',
    ])
  })

  it('picks up what was done today, here or with the coach', () => {
    const items = workoutItems({
      details,
      cardioDone: [{ name: 'Rowing machine', minutes: 7 }],
      lifts: [
        {
          day: '2026-12-18',
          exercise: 'Lat pulldown',
          weightKg: 45,
          reps: [6, 6, 8],
          setWeightsKg: [45, 45, 40],
        },
        { day: '2026-12-18', exercise: 'Face pulls', weightKg: 20, reps: [15] },
        {
          day: '2026-12-11',
          exercise: 'Concentration curl',
          weightKg: 12,
          reps: [12, 10],
        },
      ],
      today: '2026-12-18',
    })
    expect(items[0]).toMatchObject({ done: true, minutes: 7 })
    // Saved under the coach's name, so ticking more replaces it.
    expect(items[2]).toMatchObject({
      name: 'Lat pulldown',
      sets: [
        { weightKg: 45, done: true },
        { weightKg: 45, done: true },
        { weightKg: 40, reps: 8, done: true },
      ],
    })
    // The plan's weight wins over last time.
    expect(items[3]?.kind === 'sets' && items[3].sets[0]).toMatchObject({
      weightKg: 6,
      reps: 12,
    })
    expect(items.at(-1)).toMatchObject({
      name: 'Face pulls',
      sets: [{ weightKg: 20, reps: 15, done: true }],
    })
  })

  it('starts an added exercise from last time', () => {
    expect(
      addedItem(
        'Concentration curl',
        [
          {
            day: '2026-12-11',
            exercise: 'Concentration curl',
            weightKg: 12,
            reps: [12, 10],
          },
        ],
        '2026-12-18',
      ),
    ).toMatchObject({
      kind: 'sets',
      sets: [
        { weightKg: 12, reps: 12 },
        { weightKg: 12, reps: 10 },
      ],
    })
  })
})

describe('sets saved elsewhere while the workout is open', () => {
  const today = '2026-12-18'
  const curl: SetsItem = {
    kind: 'sets',
    name: 'Concentration curl',
    plan: '3 x 12',
    timed: false,
    sets: [
      { id: 0, weightKg: 12, reps: 12, done: true },
      { id: 1, weightKg: 12, reps: 12, done: false },
      { id: 2, weightKg: 12, reps: 12, done: false },
    ],
  }
  const before = [
    { day: today, exercise: 'Concentration curl', weightKg: 12, reps: [12] },
  ]
  const seen = todaySignatures(before, today)

  it('changes nothing while the server stays the same', () => {
    expect(followServer({ items: [curl], seen }, before, today)).toBeNull()
  })

  it('brings in sets told to the coach, keeping the ones still to do', () => {
    const told = [
      {
        day: today,
        exercise: 'Concentration curl',
        weightKg: 12,
        reps: [12, 10],
        setWeightsKg: [12, 10],
      },
    ]
    const next = followServer({ items: [curl], seen }, told, today)
    expect(next?.items[0]).toMatchObject({
      sets: [
        { id: 0, weightKg: 12, reps: 12, done: true },
        { id: 1, weightKg: 10, reps: 10, done: true },
        { id: 2, weightKg: 10, reps: 12, done: false },
      ],
    })
    expect(next?.seen).toEqual(todaySignatures(told, today))
  })

  it('adds an exercise the workout did not have', () => {
    const told = [
      ...before,
      { day: today, exercise: 'Plank', weightKg: 0, reps: [45], timed: true },
    ]
    const next = followServer({ items: [curl], seen }, told, today)
    expect(next?.items).toHaveLength(2)
    expect(next?.items[1]).toMatchObject({
      name: 'Plank',
      timed: true,
      sets: [{ reps: 45, done: true }],
    })
  })

  it('takes its own late saves as known, not as news', () => {
    const ticked: SetsItem = {
      ...curl,
      sets: curl.sets.map((set) => ({ ...set, done: set.id < 3 })),
    }
    const mine = savedLift(ticked)
    if (mine === null) {
      throw new Error('expected done sets')
    }
    const landed = [{ day: today, ...mine }]
    const next = followServer(
      {
        items: [ticked],
        seen,
        sent: { 'concentration curl': [liftSignature(mine)] },
      },
      landed,
      today,
    )
    expect(next?.items[0]).toBe(ticked)
  })

  it('starts watching a draft kept before it had anything seen', () => {
    expect(followServer({ items: [curl] }, before, today)?.seen).toEqual(seen)
  })
})

const exercise = (name: string, done: boolean[]): SetsItem => ({
  kind: 'sets',
  name,
  plan: '',
  timed: false,
  sets: done.map((one, id) => ({ id, weightKg: 0, reps: 10, done: one })),
})

describe('nextUp', () => {
  const items = [
    exercise('Leg press', [true, false]),
    exercise('Concentration curl', [true, true]),
    exercise('Plank', [false]),
  ]

  it('stays on an exercise with sets left', () => {
    expect(nextUp(items, 0)).toBe('Leg press')
  })

  it('skips one finished meanwhile', () => {
    expect(nextUp(items, 1)).toBe('Plank')
  })

  it('wraps round to one skipped earlier', () => {
    const later = [items[0], items[1], exercise('Plank', [true])].filter(
      (item) => item !== undefined,
    )
    expect(nextUp(later, 2)).toBe('Leg press')
  })

  it('is undefined when everything is done', () => {
    expect(
      nextUp(
        [items[1]].filter((item) => item !== undefined),
        0,
      ),
    ).toBe(undefined)
  })
})

describe('sessionMinutes', () => {
  const start = 1_000_000
  const minute = 60_000

  it('is nothing before anything is ticked', () => {
    expect(sessionMinutes(null, undefined, start + 5 * minute)).toBe(0)
  })

  it('runs on while sets are being ticked', () => {
    expect(
      sessionMinutes(start, start + 40 * minute, start + 45 * minute),
    ).toBe(45)
  })

  it('stops a few minutes after the last tick once idle', () => {
    expect(
      sessionMinutes(start, start + 50 * minute, start + 3 * 60 * minute),
    ).toBe(53)
  })
})

const curlWith = (weights: number[], done = true): SetsItem => ({
  kind: 'sets',
  name: 'Concentration curl',
  plan: '',
  timed: false,
  sets: weights.map((weightKg, id) => ({ id, weightKg, reps: 10, done })),
})

describe('newBest', () => {
  const today = '2026-12-18'
  const before = [
    {
      day: '2026-12-15',
      exercise: 'Concentration curls',
      weightKg: 12,
      reps: [10, 10],
    },
  ]

  it('names a heavier weight than any session before', () => {
    expect(newBest(curlWith([12, 14]), before, today)).toEqual({
      kind: 'kg',
      value: 14,
    })
  })

  it('is null when nothing was beaten, or on the first go', () => {
    expect(newBest(curlWith([12, 12]), before, today)).toBeNull()
    expect(newBest(curlWith([14]), [], today)).toBeNull()
    expect(newBest(curlWith([14], false), before, today)).toBeNull()
  })

  it('counts a longer hold and more bodyweight reps', () => {
    const plank: SetsItem = {
      kind: 'sets',
      name: 'Plank',
      plan: '',
      timed: true,
      sets: [{ id: 0, weightKg: 0, reps: 60, done: true }],
    }
    const held = [
      { day: '2026-12-15', exercise: 'Plank', weightKg: 0, reps: [45, 50] },
    ]
    expect(newBest(plank, held, today)).toEqual({ kind: 'seconds', value: 60 })
    const pushUps: SetsItem = {
      kind: 'sets',
      name: 'Push-ups',
      plan: '',
      timed: false,
      sets: [{ id: 0, weightKg: 0, reps: 21, done: true }],
    }
    const did = [
      { day: '2026-12-15', exercise: 'Push-ups', weightKg: 0, reps: [20] },
    ]
    expect(newBest(pushUps, did, today)).toEqual({ kind: 'reps', value: 21 })
  })
})

describe('tickedAt', () => {
  const minute = 60_000
  const start = Date.UTC(2026, 11, 18, 17)

  it('moves on with each tick during a session', () => {
    expect(tickedAt(undefined, start)).toBe(start)
    expect(tickedAt(start, start + 5 * minute)).toBe(start + 5 * minute)
    expect(tickedAt(start, start + 20 * minute)).toBe(start + 20 * minute)
  })

  it('keeps the end where it was for a set ticked after the session went idle', () => {
    expect(tickedAt(start, start + 60 * minute)).toBe(start)
    expect(
      sessionMinutes(
        start - 30 * minute,
        tickedAt(start, start + 60 * minute),
        start + 60 * minute,
      ),
    ).toBe(33)
  })
})

describe('startFor', () => {
  const now = Date.UTC(2026, 11, 18, 17)
  const base = { name: 'x', plan: '' }

  it('goes back a minute for a set of reps', () => {
    const item: GymItem = {
      ...base,
      kind: 'sets',
      timed: false,
      sets: [{ id: 0, weightKg: 12, reps: 10, done: true }],
    }
    expect(startFor(item, now)).toBe(now - 60_000)
  })

  it('goes back by the seconds held', () => {
    const item: GymItem = {
      ...base,
      kind: 'sets',
      timed: true,
      sets: [{ id: 0, weightKg: 0, reps: 45, done: true }],
    }
    expect(startFor(item, now)).toBe(now - 45_000)
  })

  it('goes back by the cardio minutes', () => {
    const item: GymItem = { ...base, kind: 'cardio', minutes: 10, done: true }
    expect(startFor(item, now)).toBe(now - 600_000)
  })
})
