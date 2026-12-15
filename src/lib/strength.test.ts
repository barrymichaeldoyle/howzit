import { describe, expect, it } from 'vitest'
import {
  exerciseHistories,
  plannedSets,
  sessionTop,
  setsText,
  weekMuscles,
} from './strength'

const lifts = [
  { day: '2026-12-14', exercise: 'Leg press', weightKg: 70, reps: [8, 8, 8] },
  { day: '2026-12-14', exercise: 'Plank', weightKg: 0, reps: [45, 45] },
  { day: '2026-12-10', exercise: 'leg press', weightKg: 60, reps: [8, 8] },
  { day: '2026-12-01', exercise: 'Cossack squat', weightKg: 0, reps: [6] },
  { day: '2026-11-20', exercise: 'Leg press', weightKg: 80, reps: [5] },
]

describe('exerciseHistories', () => {
  it('groups spellings of one exercise, newest first', () => {
    const histories = exerciseHistories(lifts)
    const press = histories.find((history) => history.key === 'leg-press')
    expect(press?.name).toBe('Leg press')
    expect(press?.sessions.map((session) => session.day)).toEqual([
      '2026-12-14',
      '2026-12-10',
      '2026-11-20',
    ])
    expect(press?.bestKg).toBe(80)
  })

  it('keeps an exercise it does not know under its own name', () => {
    const histories = exerciseHistories([
      {
        day: '2026-12-01',
        exercise: ' Turkish get-up ',
        weightKg: 8,
        reps: [3],
      },
    ])
    expect(histories[0]?.name).toBe('Turkish get-up')
    expect(histories[0]?.exercise).toBeNull()
  })
})

describe('setsText and sessionTop', () => {
  it('reads weight and reps', () => {
    expect(setsText({ weightKg: 62.5, reps: [8, 8, 7] }, 'kg')).toBe(
      '62.5 kg, 8/8/7',
    )
    expect(
      setsText(
        { weightKg: 60, reps: [8, 8, 6], setWeightsKg: [60, 50, 50] },
        'kg',
      ),
    ).toBe('60 kg, 8 then 50 kg, 8/6')
    expect(setsText({ weightKg: 0, reps: [12, 10] }, 'kg')).toBe('12/10')
  })

  it('reads pounds back as they were said', () => {
    // 135 lb told to the coach is stored as 61.23 kg.
    expect(setsText({ weightKg: 61.23, reps: [5, 5] }, 'lb')).toBe(
      '135 lb, 5/5',
    )
    expect(
      setsText(
        { weightKg: 61.23, reps: [5, 5], setWeightsKg: [61.23, 52.16] },
        'lb',
      ),
    ).toBe('135 lb, 5 then 115 lb, 5')
  })

  it('tracks reps for bodyweight work', () => {
    expect(sessionTop({ weightKg: 0, reps: [12, 15, 10] })).toBe(15)
    expect(sessionTop({ weightKg: 40, reps: [5] })).toBe(40)
  })
})

describe('weekMuscles', () => {
  it('counts the last seven days only', () => {
    const week = weekMuscles(lifts, '2026-12-14')
    expect(week.days).toBe(2)
    expect(week.totalSets).toBe(7)
    expect(week.sets.find((row) => row.muscle === 'quads')?.sets).toBe(5)
    // Glutes lead: 5 sets of leg press and half of the 2 plank sets.
    expect(week.load.glutes).toBe(1)
    expect(week.sets.find((row) => row.muscle === 'abs')?.sets).toBe(2)
  })

  it('is empty with nothing this week', () => {
    expect(weekMuscles(lifts, '2027-02-01')).toEqual({
      load: {},
      sets: [],
      totalSets: 0,
      days: 0,
    })
  })
})

describe('plannedSets', () => {
  it('reads the sets from a planned line', () => {
    expect(plannedSets('4 x 8 at 60 kg')).toBe(4)
    expect(plannedSets('3×10')).toBe(3)
    expect(plannedSets('5 min easy bike')).toBe(1)
  })
})
